import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolve } from 'node:path'
import { createController, startupFailureDetail, waitForStartup } from '../controller.js'
import { ConfigError } from '../config.js'

function deferred() { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
function agent(root = resolve('fixture')) {
  const effects = new Set()
  const notices = []
  return {
    session: { id: crypto.randomUUID(), header: { cwd: root } }, notices, effects,
    async inject(message) { assert.equal(message.role, 'user'); assert.ok(message.id); notices.push(message.content[0].text) },
    ctx: { effect(body) {
      const cleanup = body(); let pending
      const dispose = () => pending ??= Promise.resolve().then(cleanup).finally(() => effects.delete(dispose))
      effects.add(dispose); return dispose
    } },
    async dispose() { await Promise.all([...effects].map(dispose => dispose())) },
  }
}
function setup(overrides = {}) {
  const root = resolve('fixture')
  const mounted = []
  const logs = []
  const options = {
    config: { trustedRoots: [root] },
    logger: { info: message => logs.push(message), warn: message => logs.push(message) },
    discover: async () => ({ root, path: resolve(root, '.dsh/mcp.json') }),
    canonicalize: async path => path,
    load: async () => ({ root, path: resolve(root, '.dsh/mcp.json'), servers: [{ serverName: 'local', transport: 'stdio', command: 'node' }] }),
    inheritedNames: () => new Set(), isLocal: () => true,
    mount: (_agent, servers, _config, _signal, markCleanupFailed) => {
      const fiber = { uid: 1, state: 2, disposed: false, async dispose() { this.disposed = true } }
      mounted.push({ fiber, servers, markCleanupFailed }); return fiber
    },
    ...overrides,
  }
  return { controller: createController(options), mounted, logs }
}

test('deduplicates creation callbacks and owns cleanup on both lifetimes', async () => {
  const { controller, mounted } = setup(); const a = agent()
  await Promise.all([controller.attach(a), controller.attach(a)])
  assert.equal(mounted.length, 1)
  await controller.dispose()
  assert.equal(mounted[0].fiber.disposed, true)
  assert.equal(a.effects.size, 0)
  await a.dispose()
})

test('concurrent revocation, Agent disposal and unload share a single teardown', async () => {
  const pending = deferred()
  let calls = 0
  const { controller } = setup({ mount: () => ({ uid: 1, state: 2, dispose() { calls++; return pending.promise } }) })
  const a = agent()
  await controller.attach(a)
  const closing = Promise.all([controller.revoke(resolve('fixture')), a.dispose(), controller.dispose()])
  await Promise.resolve()
  pending.resolve()
  await closing
  assert.equal(calls, 1)
  assert.deepEqual(controller.snapshot(), [])
})

test('management and startup agree on absolute, live, canonical trust roots', async () => {
  const root = resolve('fixture')
  let roots = ['fixture', resolve('unavailable')]
  const { controller, mounted } = setup({
    config: { trustedRoots: { get: () => roots } },
    canonicalize: async path => {
      if (path === resolve('unavailable')) throw Error('gone')
      return root
    },
  })
  assert.equal(await controller.isTrusted(root), false)
  await controller.attach(agent())
  assert.equal(mounted.length, 0)
  roots = [resolve('alias')]
  assert.equal(await controller.isTrusted(root), true)
  await controller.attach(agent())
  assert.equal(mounted.length, 1)
  await controller.dispose()
})

test('same server name mounts separately for distinct Agents; disposal is isolated', async () => {
  const { controller, mounted } = setup(); const a = agent(), b = agent()
  await Promise.all([controller.attach(a), controller.attach(b)])
  assert.equal(mounted.length, 2)
  await a.dispose()
  assert.equal(mounted[0].fiber.disposed, true)
  assert.equal(mounted[1].fiber.disposed, false)
  await controller.dispose()
  assert.equal(mounted[1].fiber.disposed, true)
})

test('untrusted roots produce actionable notice without reading the config or spawning', async () => {
  const { controller, mounted } = setup({ config: { trustedRoots: [] }, load: () => { throw Error('must not read') } })
  const a = agent(); await controller.attach(a)
  assert.equal(mounted.length, 0); assert.match(a.notices[0], /trustedRoots/)
  await controller.dispose()
})

test('all-server validation or inherited name collision prevents every mount', async () => {
  for (const overrides of [
    { load: async () => { throw new ConfigError('Invalid transport') } },
    { inheritedNames: () => new Set(['local']) },
  ]) {
    const { controller, mounted } = setup(overrides); const a = agent()
    await controller.attach(a)
    assert.equal(mounted.length, 0); assert.equal(a.notices.length, 1)
    await controller.dispose()
  }
})

test('non-local providers and missing configuration are silent no-ops', async () => {
  for (const overrides of [{ isLocal: () => false, discover: () => { throw Error('must not probe') } }, { discover: async () => null }]) {
    const { controller, mounted } = setup(overrides); const a = agent()
    await controller.attach(a)
    assert.equal(mounted.length, 0); assert.equal(a.notices.length, 0)
    await controller.dispose()
  }
})

test('unload during configuration read never mounts late', async () => {
  const barrier = deferred(), entered = deferred()
  const { controller, mounted } = setup({ load: async () => { entered.resolve(); return barrier.promise } })
  const a = agent(); const attach = controller.attach(a)
  await entered.promise
  const dispose = controller.dispose()
  barrier.resolve({ root: resolve('fixture'), path: resolve('fixture/.dsh/mcp.json'), servers: [{ serverName: 'local' }] })
  await Promise.all([attach, dispose])
  assert.equal(mounted.length, 0); assert.equal(a.effects.size, 0)
})

test('unload interrupts startup, waits for completion and suppresses spurious failures', async () => {
  const started = deferred(), startup = deferred()
  const fiber = { uid: 1, state: 1, then(resolve, reject) { return startup.promise.then(resolve, reject) }, async dispose() {
    this.uid = null; this.state = 4; startup.resolve()
  } }
  const { controller } = setup({ mount: () => { started.resolve(); return fiber } })
  const a = agent(); const attach = controller.attach(a)
  await started.promise; await controller.dispose(); await attach
  assert.equal(fiber.state, 4); assert.equal(a.notices.length, 0)
})

test('failed startup rolls back and never puts an upstream secret in session feedback', async () => {
  let disposed = false
  const { controller } = setup({ mount: () => ({
    then(resolve, reject) { return Promise.reject(Error('token-super-secret')).then(resolve, reject) },
    async dispose() { disposed = true },
  }) })
  const a = agent(); await controller.attach(a)
  assert.equal(disposed, true); assert.match(a.notices[0], /failed to initialize/)
  assert.doesNotMatch(a.notices[0], /token-super-secret/)
  await controller.dispose()
})

test('missing dependencies (PENDING fiber) are treated as failure', async () => {
  const { controller, mounted } = setup({ mount: () => {
    const fiber = { uid: 1, state: 0, async dispose() {} }; mounted.push({ fiber }); return fiber
  } })
  const a = agent(); await controller.attach(a)
  assert.match(a.notices[0], /failed to initialize/)
  await controller.dispose()
})

test('revoking trust interrupts pending startup and leaves no exposed connection', async () => {
  const started = deferred(), startup = deferred()
  const fiber = { uid: 1, state: 1, then(resolve, reject) { return startup.promise.then(resolve, reject) }, async dispose() {
    this.uid = null; this.state = 4; startup.resolve()
  } }
  const { controller } = setup({ config: { trustedRoots: { get: () => [resolve('fixture')] } }, mount: () => { started.resolve(); return fiber } })
  const a = agent(); const attach = controller.attach(a)
  await started.promise
  await controller.revoke(resolve('fixture')); await attach
  assert.equal(fiber.state, 4); assert.deepEqual(controller.snapshot(), [])
  assert.equal(a.notices.length, 0)
  await controller.dispose()
})

function retryStatus() {
  const listeners = new Set()
  let current = { state: 'reconnecting', attempt: 1, nextRetryAtMs: Date.now() + 500 }
  return {
    current: () => current, listeners,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    publish(next) { current = next; for (const fn of listeners) fn(next) },
  }
}

test('startup failure details include safe server state but omit upstream diagnostics', () => {
  const cases = [
    [{ state: 'failed', reason: 'reconnect-disabled', lastError: 'Bearer top-secret' }, /failed \(reconnect-disabled\)/],
    [{ state: 'waiting-credentials', lastError: 'credential value top-secret' }, /waiting for credentials/],
    [{ state: 'waiting-authorization', reason: 'missing', lastError: 'token top-secret' }, /waiting for authorization \(missing\)/],
    [{ state: 'reconnecting', attempt: 2, lastError: 'token top-secret' }, /reconnecting \(attempt 2\)/],
  ]
  for (const [current, expected] of cases) {
    const detail = startupFailureDetail('codegraph', { current: () => current })
    assert.match(detail, /codegraph/)
    assert.match(detail, expected)
    assert.doesNotMatch(detail, /top-secret|Bearer|credential value|lastError/)
  }
})

test('startup allows only one scheduled retry and releases all observers', async () => {
  const signal = new AbortController().signal
  for (const next of [
    { state: 'connected', toolCount: 0 },
    { state: 'reconnecting', attempt: 2, nextRetryAtMs: Date.now() + 1000 },
    { state: 'failed', reason: 'unclosed-generation' },
    { state: 'waiting-credentials', lastError: 'secret' },
    { state: 'closed' },
  ]) {
    const status = retryStatus()
    const waiting = waitForStartup(status, Date.now() + 5000, signal)
    status.publish({ state: 'connecting', attempt: 1 })
    status.publish(next)
    if (next.state === 'connected') await waiting
    else await assert.rejects(waiting, { message: 'Project MCP startup failed' })
    assert.equal(status.listeners.size, 0)
  }
})

test('a retry must fit the remaining startup deadline, including its handshake', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const status = retryStatus(), signal = new AbortController().signal
  await assert.rejects(waitForStartup(status, 1400, signal))
  const waiting = waitForStartup(status, 1800, signal)
  status.publish({ state: 'connecting', attempt: 1 })
  t.mock.timers.tick(800)
  await assert.rejects(waiting)
  assert.equal(status.listeners.size, 0)
})

test('revocation during retry removes the observer and suppresses a failure notice', async () => {
  const status = retryStatus(), started = deferred()
  const { controller } = setup({ mount(_agent, _servers, _config, signal) {
    const pending = waitForStartup(status, Date.now() + 5000, signal)
    started.resolve()
    return Object.assign(pending, { dispose() {} })
  } })
  const a = agent(), ready = controller.attach(a)
  await started.promise
  assert.equal(status.listeners.size, 1)
  await controller.revoke(resolve('fixture'))
  await ready
  assert.equal(status.listeners.size, 0)
  assert.deepEqual(controller.snapshot(), [])
  assert.deepEqual(a.notices, [])
  await controller.dispose()
})

test('a re-grant waits for old connections to close before preparing a blank session', async () => {
  const root = resolve('fixture'), pending = deferred()
  const { controller, mounted } = setup({ isBlank: () => true })
  const a = agent()
  a.runMaintenance = task => task(new AbortController().signal)
  await controller.attach(a)
  mounted[0].fiber.dispose = () => pending.promise
  const revoked = controller.revoke(root)
  const granted = controller.prepareBlank(root)
  await Promise.resolve()
  assert.equal(mounted.length, 1)
  pending.resolve()
  await Promise.all([revoked, granted])
  assert.equal(mounted.length, 2)
  assert.equal(controller.snapshot().length, 1)
  await controller.dispose()
})

test('a save during initial discovery stays inside the creation maintenance slot', async () => {
  const root = resolve('fixture'), started = deferred(), pending = deferred()
  let first = true
  const { controller, mounted } = setup({
    isBlank: () => true,
    discover: async () => {
      if (!first) return { root, path: resolve(root, '.dsh/mcp.json') }
      first = false
      started.resolve()
      return pending.promise
    },
  })
  const a = agent(), creating = controller.attach(a)
  await started.promise
  const saved = controller.prepareBlank(root)
  pending.resolve(null)
  await creating
  assert.equal(mounted.length, 1)
  await saved
  await controller.dispose()
})

test('concurrent saves only initialize a matching idle blank session once', async () => {
  const root = resolve('fixture')
  let configured = false, reservations = 0
  const { controller, mounted } = setup({
    discover: async () => configured ? { root, path: resolve(root, '.dsh/mcp.json') } : null,
    isBlank: () => true,
  })
  const a = agent(), busy = agent(), other = agent(resolve('different'))
  a.runMaintenance = other.runMaintenance = task => { reservations++; return task(new AbortController().signal) }
  busy.runMaintenance = () => { throw Error('busy') }
  await Promise.all([a, busy, other].map(item => controller.attach(item)))
  configured = true
  await Promise.all([controller.prepareBlank(root), controller.prepareBlank(root)])
  assert.equal(reservations, 1)
  assert.equal(mounted.length, 1)
  assert.equal(controller.snapshot()[0].agent, a)
  await controller.dispose()
})

test('reconcile queues an exact active-work claim and preserves the live connection until idle', async () => {
  const root = resolve('fixture'), idle = deferred(), reconnected = deferred()
  let connected = 0, claims = 0
  const changes = []
  const { controller, mounted } = setup({ changed(event) {
    changes.push(event)
    if (event.state === 'connected' && ++connected === 2) reconnected.resolve()
  } })
  const a = agent()
  await controller.attach(a)
  const original = mounted[0].fiber
  a.whenIdle = () => idle.promise
  a.runMaintenance = task => {
    claims++
    if (claims === 1) throw Error(`agent "${a.session.id}" already has active work`)
    return task(new AbortController().signal)
  }

  assert.deepEqual(await controller.reconcile([a], root, { force: true }), [{ sessionId: a.session.id, state: 'queued' }])
  assert.equal(controller.stateOf(a), 'queued')
  assert.equal(original.disposed, false, 'the busy Agent keeps its existing connection')
  assert.equal(claims, 1)

  idle.resolve()
  await reconnected.promise
  assert.equal(claims, 2)
  assert.equal(original.disposed, true)
  assert.equal(mounted.length, 2)
  assert.ok(changes.some(event => event.state === 'queued'))
  assert.equal(controller.stateOf(a), 'connected')
  await controller.dispose()
})

test('backfill queues busy Agents and does not hold plugin activation open', async () => {
  const idle = deferred(), mountedNow = deferred(), connected = deferred()
  let claims = 0
  const { controller, mounted } = setup({ changed(event) {
    if (event.state === 'connected') connected.resolve()
  }, mount(...args) {
    const [owner, servers, config, signal, markCleanupFailed] = args
    const fiber = { uid: 1, state: 2, disposed: false, async dispose() { this.disposed = true } }
    mounted.push({ fiber, servers, markCleanupFailed })
    mountedNow.resolve()
    return fiber
  } })
  const a = agent()
  a.whenIdle = () => idle.promise
  a.runMaintenance = task => {
    claims++
    if (claims === 1) throw Error(`agent "${a.session.id}" already has active work`)
    return task(new AbortController().signal)
  }

  assert.deepEqual(await controller.backfill([a]), [{ sessionId: a.session.id, state: 'queued' }])
  assert.equal(mounted.length, 0)
  idle.resolve()
  await mountedNow.promise
  await connected.promise
  assert.equal(claims, 2)
  assert.equal(controller.stateOf(a), 'connected')
  await controller.dispose()
})

for (const mode of ['backfill', 'reconnect']) {
  test(`${mode} survives a long model turn and mounts exactly once after idle`, async t => {
    const idle = deferred(), connected = deferred()
    let busy = true, claims = 0
    const { controller, mounted } = setup({ changed({ state }) {
      if (!busy && state === 'connected') connected.resolve()
    } })
    t.after(() => controller.dispose())
    const a = agent()
    a.whenIdle = () => idle.promise
    a.runMaintenance = task => {
      claims++
      if (busy) throw Error(`agent "${a.session.id}" already has active work`)
      return task(new AbortController().signal)
    }
    if (mode === 'reconnect') await controller.attach(a)
    const before = mounted.length
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const result = mode === 'backfill' ? await controller.backfill([a])
      : await controller.reconcile([a], resolve('fixture'), { force: true })
    assert.equal(result[0].state, 'queued')
    t.mock.timers.tick(60 * 60 * 1000)
    await new Promise(resolve => setImmediate(resolve))
    t.mock.timers.reset()
    assert.equal(controller.stateOf(a), 'queued')
    assert.equal(claims, 1)
    assert.equal(mounted.length, before)
    if (before) assert.equal(mounted[0].fiber.disposed, false)
    busy = false
    idle.resolve()
    await connected.promise
    assert.equal(claims, 2)
    assert.equal(mounted.length, before + 1)
    assert.equal(controller.snapshot().length, 1)
  })
}

test('plugin unload cancels waiting backfill even when the turn never finishes', async () => {
  const { controller, mounted } = setup()
  const a = agent()
  a.whenIdle = () => new Promise(() => {})
  a.runMaintenance = () => { throw Error(`agent "${a.session.id}" already has active work`) }
  assert.equal((await controller.backfill([a]))[0].state, 'queued')
  await controller.dispose()
  assert.equal(mounted.length, 0)
  assert.equal(a.effects.size, 0)
})

test('revoking trust cancels pending backfill before discovery starts', async () => {
  const { controller, mounted } = setup()
  const a = agent(), idle = deferred()
  let busy = true
  a.whenIdle = () => idle.promise
  a.runMaintenance = task => {
    if (busy) throw Error('busy')
    return task(new AbortController().signal)
  }
  assert.equal((await controller.backfill([a]))[0].state, 'queued')
  await controller.revoke(a.session.header.cwd)
  busy = false
  idle.resolve()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(mounted.length, 0)
  assert.notEqual(controller.stateOf(a), 'queued')
  await controller.dispose()
})

test('unconfirmed MCP cleanup blocks reconnect and reports failed state', async () => {
  const { controller, mounted } = setup()
  const a = agent()
  await controller.attach(a)
  mounted[0].markCleanupFailed()
  assert.equal(controller.stateOf(a), 'failed')
  assert.deepEqual(await controller.reconcile([a], resolve('fixture'), { force: true }), [
    { sessionId: a.session.id, state: 'failed' },
  ])
  assert.equal(mounted.length, 1)
  assert.equal(mounted[0].fiber.disposed, false)
  await controller.dispose()
})

test('revocation drains queued reconnects without waiting for a busy turn', async () => {
  const root = resolve('fixture'), idle = deferred()
  const { controller, mounted } = setup()
  const a = agent()
  await controller.attach(a)
  let claims = 0
  a.runMaintenance = () => { claims++; throw Error(`agent "${a.session.id}" already has active work`) }
  a.whenIdle = () => idle.promise
  const reconnect = () => controller.reconcile([a], root, { force: true })
  assert.equal((await reconnect())[0].state, 'queued')
  assert.equal((await reconnect())[0].state, 'queued')
  assert.equal(claims, 1)
  await controller.revoke(root)
  assert.ok(mounted[0].fiber.disposed)
  assert.equal(controller.snapshot().length, 0)
  idle.resolve()
  await controller.dispose()
  assert.equal(claims, 1)
})

test('an explicit reconnect cannot mount a different configuration root', async () => {
  const { controller, mounted } = setup()
  const a = agent()
  await controller.attach(a)
  a.runMaintenance = () => { throw Error('must not claim maintenance') }
  assert.equal((await controller.reconcile([a], resolve('unrelated'), { force: true }))[0].state, 'skipped')
  assert.equal(mounted[0].fiber.disposed, false)
  assert.equal(controller.snapshot().length, 1)
  await controller.dispose()
})

test('reconcile disconnects a matching session when its project config disappears', async () => {
  const root = resolve('fixture')
  let configured = true
  const { controller, mounted } = setup({ discover: async () => configured ? {
    root, path: resolve(root, '.dsh/mcp.json'),
  } : null })
  const a = agent()
  await controller.attach(a)
  configured = false
  a.runMaintenance = task => task(new AbortController().signal)

  assert.deepEqual(await controller.reconcile([a], root), [{ sessionId: a.session.id, state: 'idle' }])
  assert.equal(mounted[0].fiber.disposed, true)
  assert.equal(controller.snapshot().length, 0)
  assert.equal(controller.stateOf(a), 'idle')
  await controller.dispose()
})

test('startupWarning is no longer injected by the controller', async () => {
  const { controller } = setup({ startupWarning: () => 'obsolete warning' })
  const a = agent()
  await controller.attach(a)
  assert.deepEqual(a.notices, [])
  await controller.dispose()
})
