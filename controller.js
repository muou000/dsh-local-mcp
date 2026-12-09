import { realpath } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { ConfigError, discoverConfig, loadWorkspaceConfig } from './config.js'

const SOURCE = { kind: 'dsh-local-mcp', form: 'notice', summary: 'Project MCP configuration' }

/** Both structural owners must await the same teardown, including in-progress startup. */
export async function disposeFiber(fiber) {
  await fiber.dispose()
  while (fiber.inertia) await fiber.inertia
}

/** Dependencies are explicit so lifecycle races can be tested without a Host or model. */
export function createController({ config, mount, inheritedNames, isLocal, logger,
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

  async function release(record) {
    if (record.fiber) {
      await disposeFiber(record.fiber)
      record.fiber = undefined
    }
  }

  async function initialize(agent, record) {
    try {
      if (!await isLocal(agent)) return
      const anchor = agent.session.header.cwd
      if (!anchor || !isAbsolute(anchor)) return
      const found = await discover(anchor)
      if (!found || record.stopped || closed) return
      const root = await canonicalize(found.root)
      record.root = root
      const roots = typeof config.trustedRoots?.get === 'function' ? config.trustedRoots.get() : config.trustedRoots
      const trusted = await Promise.all(roots.map(async value => {
        if (!isAbsolute(value)) return undefined
        try { return await canonicalize(value) } catch { return undefined }
      }))
      if (record.stopped || closed) return
      if (!trusted.includes(root)) {
        await notify(agent, `Skipped untrusted project ${root}. Add this exact directory to the Project MCP plugin's trustedRoots setting, then create a new session or restart the Host and resume this one.`)
        return
      }
      // Read after trust, and validate the complete document before mounting any server.
      const workspace = await load(anchor)
      if (!workspace || await canonicalize(workspace.root) !== root || workspace.path !== found.path) {
        throw new ConfigError('Project MCP configuration changed during discovery; reopen the session.')
      }
      if (record.stopped || closed || workspace.servers.length === 0) return
      const names = inheritedNames(agent)
      const conflicts = workspace.servers.filter(server => names.has(server.serverName)).map(server => server.serverName)
      if (conflicts.length) {
        await notify(agent, `No project servers loaded: these names already belong to inherited MCP servers: ${conflicts.join(', ')}. Rename the project entries in ${workspace.path}, then create a new session or restart the Host and resume this one.`)
        return
      }
      record.servers = workspace.servers.map(server => server.serverName)
      record.fiber = mount(agent, workspace.servers, config)
      // Store the handle before awaiting so unload can interrupt startup immediately.
      await record.fiber
      if (record.stopped || closed) { await release(record); return }
      if (record.fiber.uid === null || record.fiber.state !== 2) throw new Error('Project MCP owner did not activate')
      logger.info(`Project MCP ready for ${agent.session.id}: ${workspace.servers.map(server => server.serverName).join(', ')} (${workspace.path})`)
    } catch (error) {
      await release(record)
      if (record.stopped || closed) return
      const detail = error instanceof ConfigError
        ? `${error.message}${error.path ? ` File: ${error.path}.` : ''} Fix the configuration, then create a new session or restart the Host and resume this one.`
        : 'A project MCP server failed to initialize. Check the Host MCP diagnostics and project configuration, then create a new session or restart the Host and resume this one.'
      await notify(agent, detail)
    }
  }

  function attach(agent) {
    if (closed) return Promise.resolve()
    if (records.has(agent)) return records.get(agent).ready
    const record = { stopped: false, fiber: undefined, ready: undefined }
    records.set(agent, record)
    // The Agent owns teardown; this controller retains the same handle for plugin unload.
    record.cleanup = agent.ctx.effect(() => async () => {
      record.stopped = true
      await release(record)
      await record.ready
      records.delete(agent)
    }, 'project-mcp.agent')
    record.ready = initialize(agent, record)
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

  function snapshot() {
    return [...records.entries()].filter(([, record]) => record.fiber && !record.stopped).map(([agent, record]) => ({
      agent, sessionId: agent.session.id, root: record.root, serverNames: [...(record.servers ?? [])],
    }))
  }

  async function revoke(root) {
    const affected = [...records.values()].filter(record => record.root === root)
    for (const record of affected) record.stopped = true
    await Promise.all(affected.map(release))
    await Promise.all(affected.map(record => record.ready))
  }

  return { attach, dispose, snapshot, revoke }
}
