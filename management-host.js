import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { realpath, lstat } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { MAX_CONFIG_BYTES } from './config.js'
import { McpManagement, ManagementError, publicFailure, redactView } from './management.js'
import { installedRequire } from './runtime.js'
import { getProjectConnectionStatus } from './connection-status.js'

const require = installedRequire()
const { writeFileAtomic, withFileLock } = require('@deepseek-ai/dsh-atomic-write')
const { McpClientHost } = require('@deepseek-ai/dsh-mcp-client')
const { ToolStep } = require('@deepseek-ai/dsh-tools/pipeline')
const PREFIX = 'dsh-local-mcp/manage/'
const METHODS = ['getWorkspace', 'upsertServer', 'removeServer', 'setEnabled', 'setTrusted', 'probeServer', 'reconnect', 'watchConnections']
const MAX_REQUEST = MAX_CONFIG_BYTES + 8192
const problem = (code, message) => new ManagementError(code, message)

/** Query the installed SSH plugin's public owner-only read route, if present. */
export async function isLocalWorkspace(ctx, workspace, signal) {
  if (/^(?:\\\\(?:\?\\UNC\\)?(?:wsl\$|wsl\.localhost)\\)/i.test(workspace.path)) return false
  const connection = ctx.get('connection')
  if (connection) {
    const response = await connection.createSharedFetchHandler('/api').fetch(
      new Request('http://dsh.internal/api/dsh-ssh/manage/workspaces', { signal }), connection.browserPeer,
    )
    if (response.ok) {
      const value = await response.json()
      const row = value.workspaces?.find(row => row.id === workspace.id)
      if (row?.error || row?.binding?.mode === 'remote') return false
      if (row) return true
    } else if (response.status !== 404) return false
  }
  // Do not treat known remote-anchor directories as local when the provider is absent.
  const anchor = resolve(process.env.DSH_SSH_DATA_DIR ?? join(homedir(), '.dsh-ssh'), 'workspaces')
  const rel = relative(anchor, workspace.path)
  if (rel === '' || (!rel.startsWith('..') && !/^[/\\]|^[A-Za-z]:/.test(rel))) return false
  return true
}

/** Bounded RPC envelopes retain correlation and use the Connection's chosen carrier. */
async function envelopeOf(request, method) {
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') throw problem('bad-request', '接口需要 application/json。')
  const reader = request.body?.getReader()
  if (!reader) throw problem('bad-request', '请求缺少正文。')
  const chunks = []; let length = 0
  const cancel = () => { void reader.cancel().catch(() => {}) }
  request.signal.addEventListener('abort', cancel, { once: true })
  try {
    for (;;) {
      request.signal.throwIfAborted()
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > MAX_REQUEST) { cancel(); throw problem('too-large', '请求过大，请缩小配置后重试。') }
      chunks.push(value)
    }
    request.signal.throwIfAborted()
    let envelope
    try { envelope = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))) }
    catch { throw problem('bad-request', '请求需要有效的 UTF-8 JSON。') }
    if (!envelope || envelope.type !== 'client-request' || typeof envelope.rpcId !== 'string' || !envelope.rpcId || envelope.rpcId.length > 256 || envelope.method !== PREFIX + method || !envelope.payload || typeof envelope.payload !== 'object' || Array.isArray(envelope.payload)) {
      throw problem('bad-request', 'RPC 请求格式不正确。')
    }
    return envelope
  } finally {
    request.signal.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
}

export function registerManagementRoutes(ctx, service) {
  for (const method of METHODS) {
    ctx.connection.fetch.register({
      path: `/api/${PREFIX}${method}`, methods: ['POST'], requestBody: 'streaming',
      async fetch(request) {
        let rpcId = ''
        let result
        try {
          const envelope = await envelopeOf(request, method); rpcId = envelope.rpcId
          const payload = envelope.payload
          request.signal.throwIfAborted()
          let value
          if (method === 'getWorkspace') {
            if (Object.keys(payload).some(key => key !== 'workspaceId')) throw problem('bad-request', '请求含有不支持的字段。')
            value = await service.getWorkspace(payload.workspaceId, request.signal)
          } else if (method === 'setTrusted') {
            if (ctx.get('agents')?.currentInitiator?.()) throw problem('user-only', '项目授权只能由用户在界面确认。')
            value = await service.setTrusted(payload, { user: true, signal: request.signal })
          } else value = await service[method](payload, request.signal)
          result = { ok: true, value }
        } catch (error) {
          result = { ok: false, error: request.signal.aborted ? { code: 'project-mcp/cancelled', message: '操作已取消。', details: {} } : publicFailure(error) }
          ctx.logger?.warn(`Project MCP ${method}: ${result.error.code}: ${result.error.message}`)
        }
        return Response.json({ type: 'server-response', rpcId, result }, { headers: { 'cache-control': 'no-store' } })
      },
    })
  }
}

export async function assertToolWriteAccess(ctx, service, request, exec) {
  const policy = ctx.get('sandboxPolicy')?.resolve({ session: exec.agent?.session })
  if (!policy || policy.mode === 'read-only') throw problem('permission', '当前会话为只读权限，不能修改 MCP 配置。可由用户在管理界面操作。')
  if (policy.mode === 'danger-full-access') return
  if (policy.mode !== 'workspace-write') throw problem('permission', '当前会话没有工作区写入权限，不能修改 MCP 配置。')
  const location = await service.workspace(request.workspaceId, exec.signal)
  const allowed = [policy.workspaceRoot, ...(policy.additionalWritableRoots ?? [])]
  for (const [index, path] of allowed.entries()) {
    try {
      const stat = await lstat(path)
      if (!stat.isDirectory() || (index > 0 && stat.isSymbolicLink())) continue
      const root = await realpath(path)
      const rel = relative(root, location.root)
      if (rel === '' || (!rel.startsWith('..') && !/^[/\\\\]|^[A-Za-z]:/.test(rel))) return
    } catch { /* An unavailable grant cannot authorize a write. */ }
  }
  throw problem('permission', '此工作区超出当前会话的可写范围。')
}

export function registerManagementTool(ctx, service) {
  ctx.tools.register({
    name: 'project_mcp_manage',
    description: 'Read workspace MCP config, sessions and direct tools. Omit workspaceId for this session. Use the returned revision for changes, probe (test a saved server by name) or reconnect (apply to one sessionId or all live workspace sessions when omitted). Busy sessions reconnect when idle. Read results hide environment/header values. Trust grants are user-only.',
    parameters: {
      type: 'object', properties: {
        action: { type: 'string', enum: ['read', 'upsert', 'remove', 'set_enabled', 'probe', 'reconnect'] },
        workspaceId: { type: 'string', description: 'Workspace ID from a previous read. Defaults to the current workspace.' },
        revision: { type: 'string' }, sessionId: { type: 'string', description: 'For reconnect, use current for this Agent or an ID in sessions. Omit to reconnect all sessions in the workspace.' },
        name: { type: 'string' }, originalName: { type: 'string' },
        config: { type: 'object', additionalProperties: true }, enabled: { type: 'boolean' },
      }, required: ['action'], additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(input, exec) {
      if (Object.keys(input).some(key => !['action', 'workspaceId', 'revision', 'name', 'originalName', 'config', 'enabled', 'sessionId'].includes(key))) throw problem('bad-request', '请求含有不支持的字段。')
      const { action, ...request } = input
      try {
        if (request.workspaceId === undefined || (typeof request.workspaceId === 'string' && isAbsolute(request.workspaceId))) {
          const session = exec.agent?.session
          const path = request.workspaceId ?? session?.header.cwd
          const rows = ctx.workspaceRegistry.list()
          const current = request.workspaceId === undefined && session && rows.find(row => row.sessionIds?.includes(session.id))
          const matches = rows.filter(row => row.path === path)
          const workspace = current || (matches.length === 1 && matches[0])
          if (!workspace) throw problem('workspace-not-found', '无法确定工作区，请提供工作区 ID。')
          request.workspaceId = workspace.id
        }
        if (action !== 'read') await assertToolWriteAccess(ctx, service, request, exec)
        let value
        if (action === 'read') {
          value = await service.getWorkspace(request.workspaceId, exec.signal)
          const current = exec.agent?.session.id
          if (current && value.sessions.some(row => row.sessionId === current)) value.currentSessionId = current
        }
        else if (action === 'probe') return await service.probeServer(request, exec.signal)
        else if (action === 'reconnect') {
          if (request.sessionId === 'current') {
            if (!exec.agent?.session.id) throw problem('session-not-found', '没有可重连的当前会话。')
            request.sessionId = exec.agent.session.id
          }
          return await service.reconnect(request, exec.signal)
        }
        else if (action === 'upsert') value = await service.upsertServer(request, exec.signal)
        else if (action === 'remove') value = await service.removeServer(request, exec.signal)
        else if (action === 'set_enabled') value = await service.setEnabled(request, exec.signal)
        else throw problem('bad-request', '不支持的 MCP 管理操作；授权只能在用户界面完成。')
        return redactView(value)
      } catch (error) { throw new Error(publicFailure(error).message) }
    },
  })
}

function connectionViews(ctx, controller, root) {
  const result = []
  for (const { agent, sessionId, serverNames, root: source } of controller.snapshot()) {
    if (source !== root) continue
    let declared
    try { declared = ToolStep.capture(ctx.tools, agent).declarations } catch { /* Root is being replaced. */ }
    const program = declared?.length === 1 && declared[0].name === 'run_code'
    for (const serverName of serverNames) {
      const handle = getProjectConnectionStatus(agent, serverName)
      const status = handle?.current()
      const tools = declared?.filter(definition => {
        for (let item = definition; item; item = item.origin) if (handle?.registers(item)) return true
        return false
      }).map(tool => tool.name) ?? []
      result.push({
        sessionId, serverName, state: status?.state ?? 'connecting',
        ...(status?.state === 'connected' ? { toolCount: status.toolCount } : {}),
        visibility: !declared ? 'unknown' : program ? 'program' : 'direct', tools,
      })
    }
  }
  return result
}

export function installManagement(ctx, controller, updates, config, globalNames) {
  const ownerEntry = ctx.fiber.entry
  ctx.inject(['workspaceRegistry', 'connection'], inner => {
    const host = new McpClientHost(inner.isolate('mcpClientHost'))
    const probes = new Set()
    const lifetime = new AbortController()
    async function stopProbes(root) {
      const active = [...probes].filter(probe => !root || probe.root === root)
      for (const probe of active) probe.cancel.abort()
      await Promise.allSettled(active.map(probe => probe.done))
    }
    inner.effect(() => async () => { lifetime.abort(); await stopProbes() }, 'project-mcp.probes')
    function workspaceAgents(root) {
      const mounted = new Set(controller.snapshot().filter(row => row.root === root).map(row => row.agent))
      return inner.agents.list().filter(agent => agent.session.header.cwd === root || mounted.has(agent))
    }
    const service = new McpManagement({
      workspaces: inner.workspaceRegistry, isLocalWorkspace: (workspace, signal) => isLocalWorkspace(inner, workspace, signal),
      isTrusted: controller.isTrusted, writeFileAtomic, withFileLock,
      globalNames,
      sessions: root => workspaceAgents(root).map(agent => ({ sessionId: agent.session.id, state: controller.stateOf(agent) })),
      connections: root => connectionViews(inner, controller, root),
      waitForChange: (signal, timeout) => updates.wait(AbortSignal.any([lifetime.signal, signal].filter(Boolean)), timeout),
      async probe(root, server, signal) {
        const validated = host.validate({ ...server, expandTemplates: true, closeTimeoutMs: config.closeTimeoutMs }, ['workspace', server.serverName])
        const cancel = new AbortController()
        const probeSignal = AbortSignal.any([cancel.signal, lifetime.signal, signal].filter(Boolean))
        probeSignal.throwIfAborted()
        const probe = { root, cancel, done: host.probe(validated, { timeoutMs: Math.min(config.startupTimeoutMs, 10000), maxToolNames: 100, signal: probeSignal }) }
        probes.add(probe)
        try { return await probe.done } finally { probes.delete(probe) }
      },
      async revoke(root) { await Promise.all([stopProbes(root), controller.revoke(root)]) },
      reconcile(root, options) {
        let agents = workspaceAgents(root)
        if (options?.sessionId) agents = agents.filter(agent => agent.session.id === options.sessionId)
        return controller.reconcile(agents, root, options)
      },
      async saveTrust(root, enabled) {
        const editor = inner.get('configEditor')
        if (!editor || !ownerEntry) throw problem('settings-unavailable', '当前运行方式不支持保存项目信任设置。')
        await editor.edit(ownerEntry, current => {
          const previous = current.trustedRoots ?? []
          const next = previous.filter(value => {
            try { return realpathSync(value) !== root } catch { return value !== root }
          })
          if (enabled) next.push(root)
          return { ...current, trustedRoots: next }
        })
      },
    })
    registerManagementRoutes(inner, service)
    registerManagementTool(inner, service)
  })
}
