import { createController } from './controller.js'
import { installedRequire } from './runtime.js'
import { installManagement, isLocalWorkspace } from './management-host.js'

// Resolve shipped packages from the running installation, never the user's project.
const require = installedRequire()
const z = require('@deepseek-ai/schemastery')
const McpClient = require('@deepseek-ai/dsh-mcp-client')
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
  for (const fiber of ctx.registry.get(McpClient)?.fibers ?? []) {
    const scope = scopeOf(fiber.ctx)
    if (fiber.uid !== null && (scope === undefined || inheritedScopes.has(scope))) {
      if (typeof fiber.config?.serverName === 'string') names.add(fiber.config.serverName)
    }
  }
  return names
}

const connections = {
  name: 'project-mcp-connections',
  async apply(ctx, { servers, options }) {
    // Parallel startup has one shared failure boundary: Cordis unwinds all children.
    await Promise.all(servers.map(async server => {
      const fiber = ctx.plugin(McpClient, {
        ...server,
        startupTimeoutMs: options.startupTimeoutMs,
        toolCallTimeoutMs: options.toolCallTimeoutMs,
        closeTimeoutMs: options.closeTimeoutMs,
        expandTemplates: true,
        failOnStartupError: true,
      })
      await fiber
      // FiberState.ACTIVE = 2 in the pinned Cordis 4.1 runtime (const enum).
      if (fiber.uid === null || fiber.state !== 2) throw new Error(`Project MCP client ${server.serverName} did not activate.`)
    }))
  },
}

export async function apply(ctx, config) {
  const controller = createController({
    config,
    logger: ctx.logger,
    inheritedNames: agent => inheritedServerNames(ctx, agent),
    isLocal: async agent => {
      const fs = agent.ctx.get('fs')
      const provider = fs?.[symbols.original] ?? fs
      if (!(provider instanceof LocalFileSystem) || !agent.session.header.cwd) return false
      const workspace = ctx.get('workspaceRegistry')?.list().find(workspace => workspace.path === agent.session.header.cwd || workspace.sessionIds?.includes(agent.session.id))
      return await isLocalWorkspace(ctx, workspace ?? { path: agent.session.header.cwd })
    },
    mount: (agent, servers, options) => agent.ctx.plugin(connections, { servers, options }),
  })
  ctx.effect(() => () => controller.dispose(), 'project-mcp.owner')
  installManagement(ctx, config, controller)
  // The serial creation hook is awaited before queued input is admitted.
  ctx.on('agent/created', ({ agent }) => controller.attach(agent))
  // Existing Agents keep their already assembled capabilities. Reopen to load config.
  ctx.logger.info('Project MCP enabled for newly created or resumed local sessions. Configure trustedRoots before loading project servers.')
}
