import { createController, startupFailureDetail, waitForStartup } from './controller.js'
import { installedRequire } from './runtime.js'
import { installManagement, isLocalWorkspace } from './management-host.js'
import { createStatusUpdates, setProjectConnectionStatus } from './connection-status.js'

// Resolve shipped packages from the running installation, never the user's project.
const require = installedRequire()
const z = require('@deepseek-ai/schemastery')
const McpClient = require('@deepseek-ai/dsh-mcp-client')
const { McpClientHost } = McpClient
const { scopeOf, scopeChainOf } = require('@deepseek-ai/dsh-scope')
const { symbols } = require('@deepseek-ai/cordis')
const { LocalFileSystem } = require('@deepseek-ai/dsh-fs-local')

export const name = 'project-mcp'
export const inject = ['agents', 'tools', 'fs']
export const Config = z.object({
  trustedRoots: z.array(z.string()).default([]).volatile().description('Exact absolute project roots allowed to load project MCP configuration. No descendant wildcard.'),
  startupTimeoutMs: z.number().step(1).min(1).max(2147483647).default(30000),
  toolCallTimeoutMs: z.number().step(1).min(1).max(2147483647).default(60000),
  closeTimeoutMs: z.number().step(1).min(1).max(2147483647).default(5000),
})

/** Only compatibility lookup for standalone preset/client rows outside the global manager.
 * A row can reserve its name even with no visible tools or no live transport. */
export function inheritedServerNames(ctx, agent) {
  const names = new Set(ctx.get('mcpManager')?.list().map(server => server.name) ?? [])
  const inheritedScopes = new Set(agent ? scopeChainOf(agent) : [])
  for (const fiber of ctx.registry?.get?.(McpClient.apply)?.fibers ?? []) {
    const scope = scopeOf(fiber.ctx)
    if (fiber.uid !== null && (scope === undefined || inheritedScopes.has(scope))) {
      if (typeof fiber.config?.serverName === 'string') names.add(fiber.config.serverName)
    }
  }
  return names
}

const CODEGRAPH_TOOL = 'mcp__codegraph__codegraph_explore'
const MISSING_CODEGRAPH = `[Project MCP] ${CODEGRAPH_TOOL} is unavailable in this step. Use local search as needed.`

function registerCodeGraphGuidance(ctx) {
  ctx.inject(['systemPrompt', 'tools'], inner => {
    inner.systemPrompt.section({
      name: 'project-mcp:codegraph',
      order: inner.systemPrompt.getSectionOrder('MCP_SERVERS'),
      interpolate: false,
      // A blank desktop session can switch roots after agent/created. PTC only
      // declares run_code directly. Never persist that transient view in the inbox.
      text: ({ scope, toolStep }) => {
        const tools = toolStep && toolStep.agent === scope ? toolStep.declarations : inner.tools.getAll(scope)
        if (tools.some(tool => tool.name === CODEGRAPH_TOOL)) {
          return `Prefer ${CODEGRAPH_TOOL} for indexed workspace source and reuse the returned code. Use grep or read for gaps, stale results, non-indexed files, or required verification.`
        }
        if (tools.some(tool => tool.name === 'run_code')) return ''
        return MISSING_CODEGRAPH
      },
      replacement: 'Use the current step’s CodeGraph tool declarations and guidance.',
      retirement: 'The earlier project CodeGraph guidance no longer applies.',
    })
  })
}

const connections = {
  name: 'project-mcp-connections',
  async apply(ctx, { servers, options, signal, markCleanupFailed, changed }) {
    // Parallel startup has one shared failure boundary: Cordis unwinds all children.
    const deadline = Date.now() + options.startupTimeoutMs
    signal.throwIfAborted()
    const scope = scopeOf(ctx)
    // Each Agent owns a host, so isolate this service from sibling Agent hosts.
    const host = new McpClientHost(ctx.isolate('mcpClientHost'))
    const instances = []
    const removeStatuses = []
    let closing = false
    const close = async () => {
      closing = true
      for (const remove of removeStatuses.splice(0)) remove()
      const results = await Promise.allSettled(instances.map(instance => instance.dispose()))
      if (results.some(r => r.status === 'rejected' || (r.value && (!r.value.closeConfirmed || r.value.cleanupError)))) {
        markCleanupFailed?.()
        ctx.logger.warn('Project MCP transport cleanup was incomplete. Restart the Host before reconnecting.')
      }
      changed()
    }
    const startup = Promise.all(servers.map(async server => {
      const config = host.validate({
        ...server,
        startupTimeoutMs: options.startupTimeoutMs,
        toolCallTimeoutMs: options.toolCallTimeoutMs,
        closeTimeoutMs: options.closeTimeoutMs,
        expandTemplates: true,
        failOnStartupError: false,
      }, ['workspace', server.serverName])
      const instance = host.mount(config)
      instances.push(instance)
      const status = await instance.ready
      if (closing || signal.aborted) return
      removeStatuses.push(setProjectConnectionStatus(scope, server.serverName, status))
      removeStatuses.push(status.onChange(changed))
      changed()
      try { await waitForStartup(status, deadline, signal) }
      catch (error) {
        if (signal.aborted) throw error
        const failure = new Error(startupFailureDetail(server.serverName, status))
        failure.code = 'ERR_PROJECT_MCP_STARTUP'
        throw failure
      }
    }))
    // Cordis waits for this apply() before unloading its still-starting children.
    const cancelled = Promise.withResolvers()
    const cancel = () => cancelled.resolve()
    signal.addEventListener('abort', cancel, { once: true })
    try {
      if (signal.aborted) cancel()
      await Promise.race([startup, cancelled.promise])
      if (signal.aborted) { await close(); return }
    } catch (error) {
      await close()
      throw error
    } finally {
      signal.removeEventListener('abort', cancel)
    }
    ctx.effect(() => close, 'project-mcp: connections')
    if (servers.some(server => server.serverName === 'codegraph')) registerCodeGraphGuidance(ctx)
  },
}

export async function apply(ctx, config) {
  const updates = createStatusUpdates()
  const { changed } = updates
  ctx.on('tools/change', changed)
  ctx.on('agent-preset/selected', changed)
  const controller = createController({
    config, changed,
    logger: ctx.logger,
    inheritedNames: agent => inheritedServerNames(ctx, agent),
    isLocal: async (agent, signal) => {
      const fs = agent.ctx.get('fs')
      const provider = fs?.[symbols.original] ?? fs
      if (!(provider instanceof LocalFileSystem) || !agent.session.header.cwd) return false
      const workspace = ctx.get('workspaceRegistry')?.list().find(workspace => workspace.path === agent.session.header.cwd || workspace.sessionIds?.includes(agent.session.id))
      return isLocalWorkspace(ctx, workspace ?? { path: agent.session.header.cwd }, signal)
    },
    mount: (agent, servers, options, signal, markCleanupFailed) => agent.ctx.plugin(connections, { servers, options, signal, markCleanupFailed, changed }),
    isBlank: agent => ctx.agents.turnBoundaryOf(agent.session).lastTurn === 0,
  })
  ctx.effect(() => () => controller.dispose(), 'project-mcp.owner')
  installManagement(ctx, controller, updates, config, () => [...inheritedServerNames(ctx)])
  // The serial creation hook is awaited before queued input is admitted.
  ctx.on('agent/created', ({ agent, signal }) => controller.attach(agent, signal))
  await controller.backfill(ctx.agents.list())
  ctx.logger.info('Project MCP enabled for local sessions. Configure trustedRoots before loading project servers.')
}
