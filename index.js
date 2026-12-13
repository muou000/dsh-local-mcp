import { createController, startupFailureDetail, waitForStartup } from './controller.js'
import { installedRequire } from './runtime.js'
import { installManagement, isLocalWorkspace } from './management-host.js'
import { setProjectConnectionStatus } from './connection-status.js'

// Resolve shipped packages from the running installation, never the user's project.
const require = installedRequire()
const z = require('@deepseek-ai/schemastery')
const McpClient = require('@deepseek-ai/dsh-mcp-client')
const { McpClientHost } = require('@deepseek-ai/dsh-mcp-client')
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

/** Includes empty, connecting and failed inherited clients, not only visible tools. */
export function inheritedServerNames(ctx, agent) {
  const names = new Set(ctx.get('mcpManager')?.list().map(server => server.name) ?? [])
  const inheritedScopes = new Set(scopeChainOf(agent))
  for (const fiber of ctx.registry.get(McpClient.apply)?.fibers ?? []) {
    const scope = scopeOf(fiber.ctx)
    if (fiber.uid !== null && (scope === undefined || inheritedScopes.has(scope))) {
      if (typeof fiber.config?.serverName === 'string') names.add(fiber.config.serverName)
    }
  }
  return names
}

const CODEGRAPH_TOOL = 'mcp__codegraph__codegraph_explore'
const MISSING_CODEGRAPH = `CodeGraph is configured but ${CODEGRAPH_TOOL} is unavailable. Tell the user and use local search as needed. Check the workspace MCP connection and tool list.`

function registerCodeGraphGuidance(ctx) {
  ctx.inject(['systemPrompt', 'tools'], inner => {
    inner.systemPrompt.section({
      name: 'project-mcp:codegraph',
      order: inner.systemPrompt.getSectionOrder('MCP_SERVERS'),
      interpolate: false,
      // Use the same admission snapshot as this step, not another Agent's tools.
      text: ({ scope, toolSet }) => inner.tools.get(CODEGRAPH_TOOL, scope, toolSet)
        ? `Prefer ${CODEGRAPH_TOOL} for indexed workspace source and reuse the returned code. Use grep or read for gaps, stale results, non-indexed files, or required verification.`
        : `[Project MCP] ${MISSING_CODEGRAPH}`,
    })
  })
}

const connections = {
  name: 'project-mcp-connections',
  async apply(ctx, { servers, options, signal }) {
    // Parallel startup has one shared failure boundary: Cordis unwinds all children.
    const deadline = Date.now() + options.startupTimeoutMs
    signal.throwIfAborted()
    const scope = scopeOf(ctx)
    // Each Agent owns a host, so isolate this service from sibling Agent hosts.
    const host = new McpClientHost(ctx.isolate('mcpClientHost'))
    const instances = []
    const removeStatuses = []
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
      removeStatuses.push(setProjectConnectionStatus(scope, server.serverName, status))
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
      if (signal.aborted) return
    } catch (error) {
      await Promise.allSettled(instances.map(instance => instance.dispose()))
      removeStatuses.forEach(remove => remove())
      throw error
    } finally {
      signal.removeEventListener('abort', cancel)
    }
    ctx.effect(() => () => {
      removeStatuses.forEach(remove => remove())
      return Promise.all(instances.map(instance => instance.dispose()))
    }, 'project-mcp: connections')
    if (servers.some(server => server.serverName === 'codegraph')) registerCodeGraphGuidance(ctx)
  },
}

export async function apply(ctx, config) {
  const controller = createController({
    config,
    logger: ctx.logger,
    inheritedNames: agent => inheritedServerNames(ctx, agent),
    isLocal: async (agent, signal) => {
      const fs = agent.ctx.get('fs')
      const provider = fs?.[symbols.original] ?? fs
      if (!(provider instanceof LocalFileSystem) || !agent.session.header.cwd) return false
      const workspace = ctx.get('workspaceRegistry')?.list().find(workspace => workspace.path === agent.session.header.cwd || workspace.sessionIds?.includes(agent.session.id))
      return isLocalWorkspace(ctx, workspace ?? { path: agent.session.header.cwd }, signal)
    },
    mount: (agent, servers, options, signal) => agent.ctx.plugin(connections, { servers, options, signal }),
    startupWarning: (agent, names) => names.includes('codegraph') && !ctx.tools.get(CODEGRAPH_TOOL, agent) ? MISSING_CODEGRAPH : undefined,
    isBlank: agent => ctx.agents.turnBoundaryOf(agent.session).lastTurn === 0,
  })
  ctx.effect(() => () => controller.dispose(), 'project-mcp.owner')
  installManagement(ctx, controller)
  // The serial creation hook is awaited before queued input is admitted.
  ctx.on('agent/created', ({ agent, signal }) => controller.attach(agent, signal))
  ctx.logger.info('Project MCP enabled for newly created or resumed local sessions. Configure trustedRoots before loading project servers.')
}
