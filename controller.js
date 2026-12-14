import { realpath } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { ConfigError, discoverConfig, loadWorkspaceConfig } from './config.js'

const SOURCE = { kind: 'dsh-local-mcp', form: 'notice', summary: 'Project MCP configuration' }

/** Both structural owners must await the same teardown, including in-progress startup. */
export async function disposeFiber(fiber) {
  await fiber.dispose()
  while (fiber.inertia) await fiber.inertia
}

/** Keep the native supervisor alive for one retry, within the original startup budget. */
export async function waitForStartup(status, deadline, signal) {
  signal.throwIfAborted()
  if (status?.current().state === 'connected') return
  const remaining = deadline - Date.now()
  if (!status || remaining <= 0) throw new Error('Project MCP startup unavailable')
  const { promise, resolve, reject } = Promise.withResolvers()
  const fail = () => reject(new Error('Project MCP startup failed'))
  const observe = state => {
    if (state.state === 'connected') resolve()
    else if (state.state === 'reconnecting' && state.attempt === 1 && state.nextRetryAtMs < deadline) return
    else if (state.state !== 'connecting') fail()
  }
  const unsubscribe = status.onChange(observe)
  const timer = setTimeout(fail, remaining)
  signal.addEventListener('abort', fail, { once: true })
  try {
    observe(status.current())
    await promise
  } finally {
    clearTimeout(timer)
    unsubscribe()
    signal.removeEventListener('abort', fail)
  }
}

/** Describe a failed MCP startup using status fields, never upstream error text. */
export function startupFailureDetail(serverName, status) {
  const current = status?.current?.()
  const attempts = Number.isSafeInteger(current?.attempt) && current.attempt >= 0
    ? ` (attempt ${current.attempt})`
    : ''
  let state
  switch (current?.state) {
    case 'failed': state = `failed (${current.reason})`; break
    case 'waiting-credentials': state = 'waiting for credentials'; break
    case 'waiting-authorization': state = `waiting for authorization (${current.reason})`; break
    case 'reconnecting': state = `reconnecting${attempts}`; break
    case 'connecting': state = `connecting${attempts}`; break
    case 'connected': state = 'connected before startup completed'; break
    case 'closed': state = 'closed during startup'; break
    default: state = 'status unavailable'; break
  }
  return `A project MCP server failed to initialize: ${serverName} (connection status: ${state}).`
}

/** Dependencies are explicit so lifecycle races can be tested without a Host or model. */
export function createController({ config, mount, inheritedNames, isLocal, logger,
  isBlank = () => false, changed,
  discover = discoverConfig, load = loadWorkspaceConfig, canonicalize = realpath,
  maintenanceTimeoutMs = 300_000 }) {
  const records = new Map()
  let closed = false
  let closing

  function setState(agent, record, state) {
    if (record.state === state) return
    record.state = state
    try {
      const pending = changed?.({ sessionId: agent.session.id, state })
      pending?.catch?.(() => {})
    } catch { /* Status observers must not break lifecycle work. */ }
  }

  function stateOf(agent) { return records.get(agent)?.state ?? 'idle' }

  async function notify(agent, text) {
    logger.warn(text)
    // Injection is durable through the supported inbox API; no custom Session events.
    try { await agent.inject({ role: 'user', id: crypto.randomUUID(), content: [{ type: 'text', text: `[Project MCP] ${text}` }], source: SOURCE }) }
    catch { logger.warn('Project MCP notice could not be added to the session.') }
  }

  async function isTrusted(root) {
    const roots = typeof config.trustedRoots?.get === 'function' ? config.trustedRoots.get() : config.trustedRoots
    const paths = await Promise.all(roots.filter(isAbsolute).map(async value => {
      try { return await canonicalize(value) } catch { return undefined }
    }))
    return paths.includes(root)
  }

  function release(agent, record) {
    record.startup?.abort()
    if (!record.fiber) return Promise.resolve(!record.cleanupFailed)
    if (record.releasing) return record.releasing
    const fiber = record.fiber
    record.releasing = (async () => {
      try {
        await disposeFiber(fiber)
        if (record.cleanupFailed) {
          setState(agent, record, 'failed')
          return false
        }
        if (record.fiber === fiber) {
          record.fiber = undefined
          record.servers = undefined
          setState(agent, record, 'idle')
        }
        return true
      } catch {
        record.cleanupFailed = true
        logger.warn(`Project MCP cleanup could not be confirmed for session ${agent.session.id}; a duplicate connection is blocked.`)
        setState(agent, record, 'failed')
        return false
      } finally {
        record.releasing = undefined
      }
    })()
    return record.releasing
  }

  async function initialize(agent, record, ownerSignal, expectedRoot) {
    // Each load has a separate cancellation scope so revoking trust leaves
    // the Agent available for a later, explicitly trusted connection.
    if (closed || record.stopped) return 'skipped'
    if (record.cleanupFailed) return 'failed'
    const startup = new AbortController()
    record.startup = startup
    const signal = ownerSignal ? AbortSignal.any([startup.signal, ownerSignal]) : startup.signal
    try {
      if (signal.aborted || !await isLocal(agent, signal) || signal.aborted) return 'skipped'
      const anchor = agent.session.header.cwd
      if (!anchor || !isAbsolute(anchor)) return 'skipped'
      const found = await discover(anchor)
      if (!found || signal.aborted) return 'idle'
      const root = await canonicalize(found.root)
      if (expectedRoot && root !== expectedRoot) return 'skipped'
      record.root = root
      const trusted = await isTrusted(root)
      if (signal.aborted) return 'idle'
      if (!trusted) {
        if (expectedRoot) return 'skipped'
        await notify(agent, `Skipped untrusted project ${root} at startup. If still untrusted, use the workspace menu > Manage MCP > Trust this workspace or add the exact directory to trustedRoots, then reconnect this session.`)
        return 'skipped'
      }
      // Read after trust, and validate the complete document before mounting any server.
      const workspace = await load(anchor)
      if (!workspace || await canonicalize(workspace.root) !== root || workspace.path !== found.path) {
        throw new ConfigError('Project MCP configuration changed during discovery; reconnect this session.')
      }
      if (signal.aborted) return 'idle'
      if (workspace.servers.length === 0) return 'idle'
      const names = inheritedNames(agent)
      const conflicts = workspace.servers.filter(server => names.has(server.serverName)).map(server => server.serverName)
      if (conflicts.length) {
        await notify(agent, `No project servers loaded: these names already belong to inherited MCP servers: ${conflicts.join(', ')}. Rename the project entries in ${workspace.path}, then reconnect this session.`)
        return 'skipped'
      }
      record.servers = workspace.servers.map(server => server.serverName)
      setState(agent, record, 'connecting')
      const markCleanupFailed = () => {
        record.cleanupFailed = true
        setState(agent, record, 'failed')
      }
      record.fiber = mount(agent, workspace.servers, config, signal, markCleanupFailed)
      // Store the handle before awaiting so unload can interrupt startup immediately.
      await record.fiber
      if (signal.aborted) { await release(agent, record); return record.cleanupFailed ? 'failed' : 'idle' }
      if (record.cleanupFailed) throw new Error('Project MCP cleanup could not be confirmed')
      if (record.fiber.uid === null || record.fiber.state !== 2) throw new Error('Project MCP owner did not activate')
      logger.info(`Project MCP ready for ${agent.session.id}: ${record.servers.join(', ')} (${workspace.path})`)
      return 'connected'
    } catch (error) {
      const interrupted = signal.aborted
      await release(agent, record)
      if (record.stopped || closed || interrupted || ownerSignal?.aborted) return record.cleanupFailed ? 'failed' : 'idle'
      const detail = error?.code === 'ERR_PROJECT_MCP_STARTUP'
        ? `${error.message} Check the Host MCP diagnostics and project configuration, then reconnect this session.`
        : error instanceof ConfigError
        ? `${error.message}${error.path ? ` File: ${error.path}.` : ''} Fix the configuration, then reconnect this session.`
        : 'A project MCP server failed to initialize. Check the Host MCP diagnostics and project configuration, then reconnect this session.'
      await notify(agent, detail)
      return 'failed'
    } finally {
      if (record.startup === startup) record.startup = undefined
    }
  }

  function createRecord(agent) {
    const record = { stopped: false, creating: false, fiber: undefined, ready: Promise.resolve(), state: 'idle' }
    records.set(agent, record)
    // The Agent owns teardown; this controller retains the same handle for plugin unload.
    record.cleanup = agent.ctx.effect(() => async () => {
      record.stopped = true
      record.maintenance?.controller.abort(new Error('Agent disposed'))
      await release(agent, record)
      await record.ready
      await record.maintenance?.promise
      records.delete(agent)
    }, 'project-mcp.agent')
    return record
  }

  function attach(agent, signal) {
    if (closed) return Promise.resolve()
    if (records.has(agent)) return records.get(agent).ready
    const record = createRecord(agent)
    record.creating = true
    // Agent creation already owns the maintenance slot. Fold saves during
    // discovery into that slot instead of attempting nested maintenance.
    record.ready = (async () => {
      try {
        let state = await initialize(agent, record, signal)
        if (!record.stopped && !closed) setState(agent, record, state)
        while (record.pendingRoot && !closed && !record.stopped && !signal?.aborted && isBlank(agent)) {
          const root = record.pendingRoot
          record.pendingRoot = undefined
          await record.releasing
          if (closed || record.stopped || record.fiber || record.cleanupFailed) break
          state = await initialize(agent, record, signal, root)
          if (!record.stopped && !closed) setState(agent, record, state)
        }
      } finally { record.creating = false }
    })()
    return record.ready
  }

  function abortable(signal, promise) {
    if (signal.aborted) return Promise.reject(signal.reason ?? new Error('Operation aborted'))
    return new Promise((resolve, reject) => {
      const onAbort = () => reject(signal.reason ?? new Error('Operation aborted'))
      signal.addEventListener('abort', onAbort, { once: true })
      Promise.resolve(promise).then(
        value => { signal.removeEventListener('abort', onAbort); resolve(value) },
        error => { signal.removeEventListener('abort', onAbort); reject(error) },
      )
    })
  }

  function busyError(error) {
    return ['ERR_AGENT_BUSY', 'ERR_MAINTENANCE_BUSY'].includes(error?.code)
      || /\bbusy\b|already running|already has active work|work in progress|agent is not idle|maintenance.*active|cannot claim/i.test(String(error?.message ?? ''))
  }

  async function runMaintenance(agent, record, request) {
    if (closed || record.stopped) return 'skipped'
    if (record.cleanupFailed) return 'failed'
    const existing = record.maintenance
    if (existing) {
      if (existing.root !== request.root) return 'skipped'
      if (request.force && !existing.force) {
        if (existing.phase === 'waiting') existing.force = true
        else existing.rerunForce = true
      }
      return 'queued'
    }

    const controller = new AbortController()
    const ticket = { controller, root: request.root, force: request.force, phase: 'waiting', rerunForce: false, promise: undefined }
    record.maintenance = ticket
    record.maintenanceRoot = request.root
    const started = Promise.withResolvers()
    // The caller receives either the completed result or an immediate queue
    // acknowledgement. Teardown always waits for the separate ticket.promise.
    const resolveStarted = started.resolve
    let timer = setTimeout(() => controller.abort(Object.assign(new Error('Project MCP maintenance timed out'), { name: 'TimeoutError' })), maintenanceTimeoutMs)
    const clearQueueTimer = () => {
      if (!timer) return
      clearTimeout(timer)
      timer = undefined
    }

    async function attempt(force) {
      if (closed || record.stopped || controller.signal.aborted) return record.cleanupFailed ? 'failed' : 'skipped'
      if (request.blankOnly && !isBlank(agent)) return 'skipped'
      if (typeof agent.runMaintenance !== 'function') throw new Error('Agent maintenance is unavailable')
      let callbackStarted = false
      ticket.phase = 'claiming'
      const callback = async signal => {
        callbackStarted = true
        clearQueueTimer()
        ticket.phase = 'running'
        const combined = AbortSignal.any([controller.signal, signal])
        if (combined.aborted || closed || record.stopped) return record.cleanupFailed ? 'failed' : 'skipped'
        // Claim maintenance before touching an existing connection. A busy Agent
        // therefore keeps its currently mounted MCP until this callback runs.
        if (record.releasing && !await record.releasing) return 'failed'
        if (force) {
          const released = await release(agent, record)
          if (!released) return 'failed'
        } else if (record.fiber && !record.releasing) return 'unchanged'
        if (combined.aborted || closed || record.stopped) return record.cleanupFailed ? 'failed' : 'skipped'
        if (request.disconnect) return 'idle'
        return initialize(agent, record, combined, request.root)
      }
      try {
        // Once claimed, the callback observes cancellation through combined.
        // Drain it before freeing the ticket, even when the owner is disposed.
        return await agent.runMaintenance(callback)
      } catch (error) {
        if (!callbackStarted && busyError(error)) throw Object.assign(new Error(error.message, { cause: error }), { maintenanceBusy: true })
        throw error
      }
    }

    async function awaitIdle() {
      if (typeof agent.whenIdle !== 'function') throw new Error('Agent is busy and does not expose whenIdle')
      await abortable(controller.signal, Promise.resolve().then(() => agent.whenIdle()))
    }

    ticket.promise = (async () => {
      let result = 'skipped'
      try {
        if (record.creating) {
          setState(agent, record, 'queued')
          resolveStarted('queued')
          await abortable(controller.signal, record.ready)
        }
        let force = ticket.force
        while (!closed && !record.stopped && !controller.signal.aborted) {
          try {
            result = await attempt(force)
            setState(agent, record, result === 'unchanged' && record.fiber ? 'connected' : result)
            resolveStarted(result)
            if (ticket.rerunForce && !controller.signal.aborted && !closed && !record.stopped) {
              ticket.rerunForce = false
              force = true
              ticket.force = false
              continue
            }
            break
          } catch (error) {
            if (!error?.maintenanceBusy) throw error
            setState(agent, record, 'queued')
            resolveStarted('queued')
            ticket.phase = 'waiting'
            await awaitIdle()
            if (controller.signal.aborted) throw controller.signal.reason
            force = ticket.force || force
            // If another operation wins the race after whenIdle, yield before
            // retrying so repeated claims remain bounded by the timeout.
            await abortable(controller.signal, new Promise(resolve => setTimeout(resolve, 0)))
          }
        }
        if (controller.signal.aborted || closed || record.stopped) {
          result = record.cleanupFailed ? 'failed' : 'skipped'
          setState(agent, record, result)
          resolveStarted(result)
        }
      } catch (error) {
        if (controller.signal.reason?.name === 'TimeoutError') {
          result = 'failed'
          logger.warn(`Project MCP maintenance timed out for session ${agent.session.id}.`)
        } else if (controller.signal.aborted || record.stopped || closed) {
          result = record.cleanupFailed ? 'failed' : 'skipped'
        } else {
          result = 'failed'
          logger.warn(`Project MCP could not reconcile session ${agent.session.id}.`)
        }
        setState(agent, record, result)
        resolveStarted(result)
      } finally {
        clearQueueTimer()
        if (record.maintenance === ticket) {
          record.maintenance = undefined
          record.maintenanceRoot = undefined
        }
      }
      return result
    })()
    return started.promise
  }

  async function backfill(agents) {
    return Promise.all([...agents].map(async agent => {
      if (closed) return { sessionId: agent.session.id, state: 'skipped' }
      const record = records.get(agent)
      if (record?.stopped) return { sessionId: agent.session.id, state: 'skipped' }
      if (record?.cleanupFailed) return { sessionId: agent.session.id, state: 'failed' }
      if (record?.fiber && !record.releasing) return { sessionId: agent.session.id, state: 'unchanged' }
      const current = record ?? createRecord(agent)
      const state = await runMaintenance(agent, current, { root: undefined, force: false })
      return { sessionId: agent.session.id, state }
    }))
  }

  async function reconcile(agents, root, { sessionId, force = false } = {}) {
    let expectedRoot
    try { expectedRoot = await canonicalize(root) } catch {
      return [...agents].map(agent => ({ sessionId: agent.session.id, state: 'skipped' }))
    }
    return Promise.all([...agents].map(async agent => {
      if (sessionId && agent.session.id !== sessionId) return { sessionId: agent.session.id, state: 'skipped' }
      if (closed) return { sessionId: agent.session.id, state: 'skipped' }
      const anchor = agent.session.header.cwd
      if (!anchor || !isAbsolute(anchor)) return { sessionId: agent.session.id, state: 'skipped' }
      let found
      try {
        if (!await isLocal(agent)) return { sessionId: agent.session.id, state: 'skipped' }
        found = await discover(anchor)
      } catch {
        return { sessionId: agent.session.id, state: 'skipped' }
      }
      const record = records.get(agent)
      if (!found) {
        if (record?.root !== expectedRoot) return { sessionId: agent.session.id, state: 'idle' }
        if (!await isTrusted(expectedRoot)) {
          record.maintenance?.controller.abort(new Error('Workspace trust revoked'))
          await release(agent, record)
          setState(agent, record, record.cleanupFailed ? 'failed' : 'skipped')
          return { sessionId: agent.session.id, state: record.cleanupFailed ? 'failed' : 'skipped' }
        }
        if (record.stopped) return { sessionId: agent.session.id, state: 'skipped' }
        if (!record.fiber && !record.maintenance) return { sessionId: agent.session.id, state: 'idle' }
        const state = await runMaintenance(agent, record, { root: expectedRoot, force: true, disconnect: true })
        return { sessionId: agent.session.id, state }
      }
      let discoveredRoot
      try { discoveredRoot = await canonicalize(found.root) } catch {
        return { sessionId: agent.session.id, state: 'skipped' }
      }
      if (discoveredRoot !== expectedRoot) return { sessionId: agent.session.id, state: 'skipped' }
      if (!await isTrusted(expectedRoot)) {
        if (record && (record.root === expectedRoot || record.maintenanceRoot === expectedRoot)) {
          record.maintenance?.controller.abort(new Error('Workspace trust revoked'))
          await release(agent, record)
          setState(agent, record, record.cleanupFailed ? 'failed' : 'skipped')
        }
        return { sessionId: agent.session.id, state: record?.cleanupFailed ? 'failed' : 'skipped' }
      }
      const current = record ?? createRecord(agent)
      if (current.cleanupFailed) return { sessionId: agent.session.id, state: 'failed' }
      if (current.stopped) return { sessionId: agent.session.id, state: 'skipped' }
      if (current.fiber && !current.releasing && !force) return { sessionId: agent.session.id, state: 'unchanged' }
      const state = await runMaintenance(agent, current, { root: expectedRoot, force })
      return { sessionId: agent.session.id, state }
    }))
  }

  function dispose() {
    return closing ??= (async () => {
      closed = true
      const current = [...records]
      for (const [, record] of current) record.stopped = true
      for (const [, record] of current) record.maintenance?.controller.abort(new Error('Controller disposed'))
      await Promise.all(current.map(([agent, record]) => release(agent, record)))
      await Promise.all(current.map(([, record]) => record.ready))
      await Promise.all(current.map(([, record]) => record.maintenance?.promise))
      await Promise.all(current.map(([, record]) => record.cleanup()))
      records.clear()
    })()
  }

  // DSH may create the empty tab long before the project is configured. Never
  // replace a live group or change the capabilities of a conversation in use.
  async function prepareBlank(root) {
    await Promise.all([...records].map(([agent, record]) => {
      if (agent.session.header.cwd !== root || record.stopped || (record.fiber && !record.releasing)) return
      if (record.creating) {
        record.pendingRoot = root
        return record.ready
      }
      return runMaintenance(agent, record, { root, force: false, blankOnly: true }).catch(() => {
        logger.warn(`Project MCP could not prepare session ${agent.session.id}. Reopen it to load the saved configuration.`)
      })
    }))
  }

  function snapshot() {
    return [...records.entries()].filter(([, record]) => record.fiber && !record.stopped && !record.releasing && !record.cleanupFailed).map(([agent, record]) => ({
      agent, sessionId: agent.session.id, root: record.root, serverNames: [...(record.servers ?? [])],
    }))
  }

  async function revoke(root) {
    const affected = [...records].filter(([, record]) => record.root === root || record.maintenanceRoot === root)
    for (const [, record] of affected) record.maintenance?.controller.abort(new Error('Workspace trust revoked'))
    await Promise.all(affected.map(([agent, record]) => release(agent, record)))
    await Promise.all(affected.map(([, record]) => record.ready))
    await Promise.all(affected.map(([, record]) => record.maintenance?.promise))
  }

  return { attach, backfill, reconcile, stateOf, dispose, snapshot, revoke, prepareBlank, isTrusted }
}
