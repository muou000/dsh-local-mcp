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
  isBlank = () => false, startupWarning,
  discover = discoverConfig, load = loadWorkspaceConfig, canonicalize = realpath }) {
  const records = new Map()
  let closed = false
  let closing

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

  function release(record) {
    record.startup?.abort()
    if (!record.fiber) return
    return record.releasing ??= disposeFiber(record.fiber).then(() => {
      record.fiber = undefined
      record.releasing = undefined
    })
  }

  async function initialize(agent, record, ownerSignal, savedRoot) {
    // Revocation cancels this load, not the Agent. Only a later trusted save
    // for an idle blank session can start another load on the same record.
    record.startup = new AbortController()
    const signal = ownerSignal ? AbortSignal.any([record.startup.signal, ownerSignal]) : record.startup.signal
    try {
      if (signal.aborted || !await isLocal(agent, signal) || signal.aborted) return
      const anchor = agent.session.header.cwd
      if (!anchor || !isAbsolute(anchor)) return
      const found = await discover(anchor)
      if (!found || signal.aborted) return
      const root = await canonicalize(found.root)
      if (savedRoot && root !== savedRoot) return
      record.root = root
      const trusted = await isTrusted(root)
      if (signal.aborted) return
      if (!trusted) {
        if (savedRoot) return
        await notify(agent, `Skipped untrusted project ${root} at startup. If still untrusted, use the workspace menu > Manage MCP > Trust this workspace or add the exact directory to trustedRoots. For an existing conversation, create a new session or restart the Host and resume.`)
        return
      }
      // Read after trust, and validate the complete document before mounting any server.
      const workspace = await load(anchor)
      if (!workspace || await canonicalize(workspace.root) !== root || workspace.path !== found.path) {
        throw new ConfigError('Project MCP configuration changed during discovery; reopen the session.')
      }
      if (signal.aborted || workspace.servers.length === 0) return
      const names = inheritedNames(agent)
      const conflicts = workspace.servers.filter(server => names.has(server.serverName)).map(server => server.serverName)
      if (conflicts.length) {
        await notify(agent, `No project servers loaded: these names already belong to inherited MCP servers: ${conflicts.join(', ')}. Rename the project entries in ${workspace.path}, then create a new session or restart the Host and resume this one.`)
        return
      }
      record.servers = workspace.servers.map(server => server.serverName)
      record.fiber = mount(agent, workspace.servers, config, signal)
      // Store the handle before awaiting so unload can interrupt startup immediately.
      await record.fiber
      if (signal.aborted) { await release(record); return }
      if (record.fiber.uid === null || record.fiber.state !== 2) throw new Error('Project MCP owner did not activate')
      const warning = startupWarning?.(agent, record.servers)
      if (warning) return notify(agent, warning)
      logger.info(`Project MCP ready for ${agent.session.id}: ${record.servers.join(', ')} (${workspace.path})`)
    } catch (error) {
      const interrupted = signal.aborted
      await release(record)
      if (record.stopped || closed || interrupted || ownerSignal?.aborted) return
      const detail = error?.code === 'ERR_PROJECT_MCP_STARTUP'
        ? `${error.message} Check the Host MCP diagnostics and project configuration, then create a new session or restart the Host and resume this one.`
        : error instanceof ConfigError
        ? `${error.message}${error.path ? ` File: ${error.path}.` : ''} Fix the configuration, then create a new session or restart the Host and resume this one.`
        : 'A project MCP server failed to initialize. Check the Host MCP diagnostics and project configuration, then create a new session or restart the Host and resume this one.'
      await notify(agent, detail)
    }
  }

  function attach(agent, signal) {
    if (closed) return Promise.resolve()
    if (records.has(agent)) return records.get(agent).ready
    const record = { stopped: false, creating: true, fiber: undefined, ready: undefined }
    records.set(agent, record)
    // The Agent owns teardown; this controller retains the same handle for plugin unload.
    record.cleanup = agent.ctx.effect(() => async () => {
      record.stopped = true
      await release(record)
      await record.ready
      records.delete(agent)
    }, 'project-mcp.agent')
    // Agent creation already owns the maintenance slot. Fold saves during
    // discovery into that slot instead of attempting nested maintenance.
    record.ready = (async () => {
      try {
        await initialize(agent, record, signal)
        while (record.pendingRoot && !closed && !record.stopped && !signal?.aborted && isBlank(agent)) {
          const root = record.pendingRoot
          record.pendingRoot = undefined
          await record.releasing
          if (closed || record.stopped || record.fiber) break
          await initialize(agent, record, signal, root)
        }
      } finally { record.creating = false }
    })()
    return record.ready
  }

  function dispose() {
    return closing ??= (async () => {
      closed = true
      const current = [...records.values()]
      for (const record of current) record.stopped = true
      await Promise.all(current.map(release))
      await Promise.all(current.map(record => record.ready))
      await Promise.all(current.map(record => record.cleanup()))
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
      // Queue concurrent saves behind this Agent's discovery. Maintenance keeps
      // a first message arriving during startup queued until discovery settles.
      record.ready = record.ready.then(async () => {
        await record.releasing
        if (closed || record.stopped || record.fiber || !isBlank(agent)) return
        return agent.runMaintenance(signal => initialize(agent, record, signal, root))
      }).catch(() => {
        // A busy Agent can refuse maintenance. The configuration is already saved.
        logger.warn(`Project MCP could not prepare session ${agent.session.id}. Reopen it to load the saved configuration.`)
      })
      return record.ready
    }))
  }

  function snapshot() {
    return [...records.entries()].filter(([, record]) => record.fiber && !record.stopped && !record.releasing).map(([agent, record]) => ({
      agent, sessionId: agent.session.id, root: record.root, serverNames: [...(record.servers ?? [])],
    }))
  }

  async function revoke(root) {
    const affected = [...records.values()].filter(record => record.root === root)
    await Promise.all(affected.map(release))
    await Promise.all(affected.map(record => record.ready))
  }

  return { attach, dispose, snapshot, revoke, prepareBlank, isTrusted }
}
