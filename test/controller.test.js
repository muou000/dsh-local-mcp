import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolve } from 'node:path'
import { createController } from '../controller.js'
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
    mount: (_agent, servers) => {
      const fiber = { uid: 1, state: 2, disposed: false, async dispose() { this.disposed = true } }
      mounted.push({ fiber, servers }); return fiber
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
