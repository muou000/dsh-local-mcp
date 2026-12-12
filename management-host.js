import { homedir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { realpath, lstat } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { McpManagement, ManagementError, publicFailure, redactView } from './management.js'
import { installedRequire } from './runtime.js'

const require = installedRequire()
const { writeFileAtomic, withFileLock } = require('@deepseek-ai/dsh-atomic-write')
const McpClient = require('@deepseek-ai/dsh-mcp-client')
const { scopeOf } = require('@deepseek-ai/dsh-scope')
const PREFIX = 'dsh-local-mcp/manage/'
const METHODS = ['getWorkspace', 'getGlobal', 'upsertServer', 'removeServer', 'setEnabled', 'setTrusted']
const MAX_REQUEST = 1024 * 1024 + 8192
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

async function trusted(roots, root) {
  return (await Promise.all(roots.map(async path => {
    try { return await realpath(path) } catch { return undefined }
  }))).includes(root)
}

function globalAdapter(ctx) {
  function describe() {
    const editor = ctx.get('configEditor'), settings = ctx.get('settings'), manager = ctx.get('mcpManager')
    const entries = editor?.entries().filter(entry => entry.options.name === '@deepseek-ai/dsh-mcp-manager' && entry.fiber?.state === 2) ?? []
    if (entries.length !== 1 || !settings || !manager) throw problem('global-unavailable', '全局 MCP 配置服务尚未就绪，请刷新后重试。')
    const ns = entries[0].options.id
    const descriptor = settings.describe({ redactSecrets: true }).find(row => row.ns === ns)
    if (!descriptor) throw problem('global-unavailable', '无法读取全局 MCP 配置，请确认原生 MCP manager 已启用。')
    return { settings, ns, descriptor, manager }
  }
  return {
    read() {
      const { descriptor, manager, settings } = describe()
      return { revision: descriptor.revision, servers: descriptor.value.servers ?? {}, base: descriptor.base?.servers ?? {}, statuses: manager.list(), path: settings.documentPath }
    },
    async mutate(ops, expectedRevision) {
      const { settings, ns } = describe()
      await settings.mutate(ns, ops, expectedRevision)
    },
  }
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
          } else if (method === 'getGlobal') {
            if (Object.keys(payload).length) throw problem('bad-request', '全局读取不接受额外字段。')
            value = service.getGlobal()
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
  if (policy.mode !== 'workspace-write' || request.scope === 'global') throw problem('permission', '修改全局 MCP 配置需要完整访问权限，或由用户在界面操作。')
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
    description: 'Read or edit workspace or global MCP servers through the same service as the MCP management UI. Read results hide environment/header values. Trust grants are user-only and cannot be changed by this tool. Workspace writes apply to new/resumed Agents and empty sessions without project connections.',
    parameters: {
      type: 'object', properties: {
        action: { type: 'string', enum: ['read', 'upsert', 'remove', 'set_enabled'] },
        scope: { type: 'string', enum: ['workspace', 'global'] },
        workspaceId: { type: 'string' }, revision: { type: ['string', 'integer'] },
        name: { type: 'string' }, originalName: { type: 'string' },
        config: { type: 'object', additionalProperties: true }, enabled: { type: 'boolean' },
      }, required: ['action', 'scope'], additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(input, exec) {
      if (Object.keys(input).some(key => !['action', 'scope', 'workspaceId', 'revision', 'name', 'originalName', 'config', 'enabled'].includes(key))) throw problem('bad-request', '请求含有不支持的字段。')
      const { action, ...request } = input
      try {
        if (!['workspace', 'global'].includes(input.scope)) throw problem('bad-request', '不支持的配置范围。')
        if (action !== 'read') await assertToolWriteAccess(ctx, service, request, exec)
        let value
        if (action === 'read') value = input.scope === 'global' ? service.getGlobal() : await service.getWorkspace(input.workspaceId, exec.signal)
        else if (action === 'upsert') value = await service.upsertServer(request, exec.signal)
        else if (action === 'remove') value = await service.removeServer(request, exec.signal)
        else if (action === 'set_enabled') value = await service.setEnabled(request, exec.signal)
        else throw problem('bad-request', '不支持的 MCP 管理操作；授权只能在用户界面完成。')
        return redactView(value)
      } catch (error) { throw new Error(publicFailure(error).message) }
    },
  })
}

export function installManagement(ctx, config, controller) {
  const ownerEntry = ctx.fiber.entry
  const roots = () => typeof config.trustedRoots?.get === 'function' ? config.trustedRoots.get() : config.trustedRoots
  ctx.inject(['workspaceRegistry', 'connection'], inner => {
    const service = new McpManagement({
      workspaces: inner.workspaceRegistry, isLocalWorkspace: (workspace, signal) => isLocalWorkspace(inner, workspace, signal),
      isTrusted: root => trusted(roots(), root), global: globalAdapter(inner), writeFileAtomic, withFileLock,
      globalNames: () => {
        const names = new Set(inner.get('mcpManager')?.list().map(row => row.name) ?? [])
        for (const fiber of inner.registry.get(McpClient)?.fibers ?? []) if (fiber.uid !== null && scopeOf(fiber.ctx) === undefined && typeof fiber.config?.serverName === 'string') names.add(fiber.config.serverName)
        return [...names]
      },
      connections: root => {
        const result = []
        for (const record of controller.snapshot().filter(record => record.root === root)) {
          for (const fiber of inner.registry.get(McpClient)?.fibers ?? []) {
            if (fiber.uid !== null && scopeOf(fiber.ctx) === record.agent && record.serverNames.includes(fiber.config.serverName)) {
              const status = McpClient.connectionStatusOf(fiber)?.current()
              result.push({
                sessionId: record.sessionId, serverName: fiber.config.serverName, state: status?.state ?? 'connecting',
                ...(status?.state === 'connected' ? { toolCount: status.toolCount } : {}),
              })
            }
          }
        }
        return result
      },
      revoke: root => controller.revoke(root),
      prepareBlank: root => controller.prepareBlank(root),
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
