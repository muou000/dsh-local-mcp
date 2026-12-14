import { createHash } from 'node:crypto'
import { lstat, mkdir, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { ConfigError, MAX_CONFIG_BYTES, SERVER_NAME, discoverConfig, parseConfigDocument, readConfigText, resolveServer, validateConfigDocument } from './config.js'

const own = (value, key) => Object.hasOwn(value, key)
const rows = document => Object.entries(document.mcpServers).map(([name, config]) => ({ name, config }))
export class ManagementError extends Error {
  constructor(code, message) { super(message); this.code = `project-mcp/${code}` }
}
const fail = (code, message) => { throw new ManagementError(code, message) }
function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value) }
function fields(value, allowed) {
  if (!object(value) || Object.keys(value).some(key => !allowed.includes(key))) fail('bad-request', '请求格式不正确，或含有不支持的字段。')
}
function serverName(name) {
  if (typeof name !== 'string' || !SERVER_NAME.test(name)) fail('bad-request', '服务名需为 1–32 个字母、数字、下划线或短横线。')
}
function detached(value) {
  let text
  try { text = JSON.stringify(value) } catch { fail('bad-request', '配置必须是有效的 JSON。') }
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_CONFIG_BYTES) fail('too-large', '配置不能超过 1 MiB。')
  return JSON.parse(text)
}
function revision(text) { return createHash('sha256').update(text).digest('hex') }
async function info(path) {
  try { return await lstat(path) }
  catch (error) { if (error.code === 'ENOENT') return null; throw error }
}
/** Shared application operations. RPC and agent tools use this exact object. */
export class McpManagement {
  constructor(dependencies) { this.deps = dependencies }

  async workspace(id, signal) {
    if (typeof id !== 'string' || !id) fail('bad-request', '请选择有效的工作区。')
    const workspace = this.deps.workspaces.get(id)
    if (!workspace) fail('workspace-not-found', '该工作区已删除，请刷新工作区列表。')
    if (!isAbsolute(workspace.path) || !await this.deps.isLocalWorkspace(workspace, signal)) {
      fail('remote-workspace', '此版本仅支持本机工作区的 MCP 配置；SSH 和 WSL 工作区暂不支持。')
    }
    const root = await realpath(workspace.path)
    if (root !== workspace.path) fail('workspace-changed', '工作区目录已被替换，请重新添加工作区后再管理 MCP。')
    if (!(await lstat(root)).isDirectory()) fail('workspace-unavailable', '工作区目录不可用。')
    return { workspace, root, path: join(root, '.dsh', 'mcp.json') }
  }

  async hasLocalFile(location) {
    const directory = await info(join(location.root, '.dsh'))
    if (directory?.isSymbolicLink() || (directory && !directory.isDirectory())) fail('unsafe-path', '管理界面不写入符号链接或非目录的 .dsh 路径。')
    const file = directory ? await info(location.path) : null
    if (file?.isSymbolicLink() || (file && !file.isFile())) fail('unsafe-path', '管理界面要求 MCP 配置为项目内的普通文件。')
    return !!file
  }

  async localDocument(location) {
    if (!await this.hasLocalFile(location)) return { document: { mcpServers: {} }, revision: 'missing', exists: false }
    const text = await readConfigText(location.path)
    return { document: parseConfigDocument(text, location.path), revision: revision(text), exists: true }
  }

  async getWorkspace(workspaceId, signal) {
    const location = await this.workspace(workspaceId, signal)
    const stored = await this.localDocument(location)
    let inherited = null
    if (!stored.exists) {
      const effective = await discoverConfig(location.root)
      if (effective && await realpath(effective.root) !== location.root) {
        inherited = { root: effective.root, path: effective.path, servers: rows(parseConfigDocument(await readConfigText(effective.path), effective.path)) }
      }
    }
    signal?.throwIfAborted()
    return {
      workspaceId, workspaceName: location.workspace.title, root: location.root, path: location.path,
      exists: stored.exists, revision: stored.revision, trusted: await this.deps.isTrusted(location.root), writable: true,
      servers: rows(stored.document), inherited, globalNames: this.deps.globalNames(),
      ...this.status(location.root),
    }
  }

  status(root) {
    const value = { sessions: this.deps.sessions?.(root) ?? [], connections: this.deps.connections(root) }
    return { ...value, statusRevision: revision(JSON.stringify(value)) }
  }

  async watchConnections(request, signal) {
    fields(request, ['workspaceId', 'statusRevision'])
    if (typeof request.statusRevision !== 'string') fail('bad-request', '缺少连接状态版本。')
    const { root } = await this.workspace(request.workspaceId, signal)
    const until = Date.now() + 20000
    // The snapshot and waiter registration share one synchronous turn. Other
    // workspaces can wake us, but their changes are never sent to this view.
    for (;;) {
      signal?.throwIfAborted()
      const current = this.status(root)
      const remaining = until - Date.now()
      if (current.statusRevision !== request.statusRevision || remaining <= 0) return current
      await this.deps.waitForChange(signal, remaining)
    }
  }

  async trustedDocument(request, signal) {
    const location = await this.workspace(request.workspaceId, signal)
    const stored = await this.localDocument(location)
    if (request.revision !== stored.revision) fail('conflict', '配置已变化，请刷新后重试。')
    if (!stored.exists || !await this.deps.isTrusted(location.root)) fail('untrusted', '请先在管理界面信任含有本地配置的工作区。')
    signal?.throwIfAborted()
    return { ...location, servers: stored.document.mcpServers }
  }

  async probeServer(request, signal) {
    fields(request, ['workspaceId', 'name', 'revision']); serverName(request.name)
    const { root, path, servers } = await this.trustedDocument(request, signal)
    if (!own(servers, request.name)) fail('not-found', '服务已被移除，请刷新后重试。')
    const server = resolveServer(request.name, servers[request.name], root, path)
    const result = await this.deps.probe(root, server, signal)
    // Never forward transport exceptions, URLs, server instructions or cleanup diagnostics.
    return {
      ok: result.ok, durationMs: result.durationMs, closeConfirmed: result.closeConfirmed,
      cleanupFailed: !result.closeConfirmed || Boolean(result.cleanupError),
      ...(result.ok ? { toolNames: result.toolNames, truncated: result.truncated } : { stage: result.stage }),
    }
  }

  async reconnect(request, signal) {
    fields(request, ['workspaceId', 'sessionId', 'revision'])
    const { sessionId } = request
    if (sessionId !== undefined && (typeof sessionId !== 'string' || !sessionId)) fail('bad-request', '请选择有效会话。')
    const { root } = await this.trustedDocument(request, signal)
    if (sessionId && !this.deps.sessions(root).some(row => row.sessionId === sessionId)) {
      fail('session-not-found', '该会话不在此工作区或已关闭，请刷新后重试。')
    }
    return { results: await this.deps.reconcile(root, { sessionId, force: true }) }
  }

  async mutateWorkspace(request, change, signal) {
    if (typeof request.revision !== 'string') fail('bad-request', '缺少配置版本，请刷新后重试。')
    const location = await this.workspace(request.workspaceId, signal)
    await mkdir(join(location.root, '.dsh'), { recursive: true })
    // Reject directory aliases before obtaining the same-directory writer lock.
    await this.hasLocalFile(location)
    await this.deps.withFileLock(location.path, async () => {
      signal?.throwIfAborted()
      const currentLocation = await this.workspace(request.workspaceId, signal)
      if (currentLocation.root !== location.root) fail('conflict', '工作区目录已改变，请刷新后重试。')
      const current = await this.localDocument(location)
      if (current.revision !== request.revision) fail('conflict', '配置已被其他窗口或程序修改，请刷新后重新编辑。')
      const next = current.document
      change(next.mcpServers)
      validateConfigDocument(next, location.path)
      const text = `${JSON.stringify(next, null, 2)}\n`
      if (Buffer.byteLength(text) > MAX_CONFIG_BYTES) fail('too-large', '配置不能超过 1 MiB。')
      signal?.throwIfAborted()
      // Recheck immediately before publication, including outside-editor changes.
      const latest = await this.hasLocalFile(location) ? revision(await readConfigText(location.path)) : 'missing'
      if (latest !== current.revision) fail('conflict', '配置刚被修改，请刷新后重试。')
      signal?.throwIfAborted()
      await this.deps.writeFileAtomic(location.path, text, { mode: 0o600 })
    }, { signal })
    if (await this.deps.isTrusted(location.root)) await this.deps.reconcile?.(location.root)
    return this.getWorkspace(request.workspaceId, signal)
  }

  async upsertServer(request, signal) {
    fields(request, ['workspaceId', 'originalName', 'name', 'config', 'revision'])
    serverName(request.name)
    if (request.originalName !== undefined) serverName(request.originalName)
    if (!object(request.config)) fail('bad-request', '服务器配置必须是 JSON 对象。')
    const config = detached(request.config)
    if (this.deps.globalNames().includes(request.name)) fail('name-conflict', '此名称已用于全局 MCP，请为项目服务使用不同名称。')
    return this.mutateWorkspace(request, servers => {
      if (request.originalName && !own(servers, request.originalName)) fail('not-found', '服务已被移除，请刷新后重试。')
      if (request.name !== request.originalName && own(servers, request.name)) fail('name-conflict', '项目中已存在同名服务。')
      if (request.originalName && request.originalName !== request.name) delete servers[request.originalName]
      Object.defineProperty(servers, request.name, { value: config, writable: true, enumerable: true, configurable: true })
    }, signal)
  }

  async removeServer(request, signal) {
    fields(request, ['workspaceId', 'name', 'revision']); serverName(request.name)
    return this.mutateWorkspace(request, servers => {
      if (!own(servers, request.name)) fail('not-found', '服务已被移除，请刷新后重试。')
      delete servers[request.name]
    }, signal)
  }

  async setEnabled(request, signal) {
    fields(request, ['workspaceId', 'name', 'enabled', 'revision']); serverName(request.name)
    if (typeof request.enabled !== 'boolean') fail('bad-request', '启用状态必须为布尔值。')
    return this.mutateWorkspace(request, servers => {
      if (!own(servers, request.name)) fail('not-found', '服务已被移除，请刷新后重试。')
      if (request.enabled && this.deps.globalNames().includes(request.name)) fail('name-conflict', '名称已被全局服务使用，请先改名。')
      servers[request.name].enabled = request.enabled
    }, signal)
  }

  async setTrusted(request, { user = false, signal } = {}) {
    fields(request, ['workspaceId', 'trusted'])
    if (!user) fail('user-only', '项目授权只能由用户在管理界面确认。')
    if (typeof request.trusted !== 'boolean') fail('bad-request', '信任状态必须为布尔值。')
    const location = await this.workspace(request.workspaceId, signal)
    signal?.throwIfAborted()
    await this.deps.saveTrust(location.root, request.trusted)
    if (!request.trusted) await this.deps.revoke(location.root)
    else await this.deps.reconcile?.(location.root)
    return this.getWorkspace(request.workspaceId, signal)
  }
}

export function publicFailure(error) {
  if (error instanceof ManagementError) return { code: error.code, message: error.message, details: {} }
  if (error instanceof ConfigError) return { code: 'project-mcp/invalid-config', message: `${error.message}${error.path ? ` (${error.path})` : ''}`, details: {} }
  if (['ENOENT', 'ENOTDIR'].includes(error?.code)) return { code: 'project-mcp/workspace-unavailable', message: '工作区目录或配置文件已不存在，请刷新后重试。', details: {} }
  if (['EACCES', 'EPERM'].includes(error?.code)) return { code: 'project-mcp/permission', message: '无法访问配置文件，请检查目录权限。', details: {} }
  return { code: 'project-mcp/operation-failed', message: 'MCP 配置操作失败，请检查配置字段和 Host 日志后重试。', details: {} }
}

/** Agent read results do not echo literal environment or header credentials. */
export function redactView(view) {
  const result = structuredClone(view)
  for (const row of [...result.servers, ...(result.inherited?.servers ?? [])]) {
    if (!row.config) continue
    for (const field of ['env', 'headers']) if (row.config[field]) {
      row.config[field] = Object.fromEntries(Object.keys(row.config[field]).map(key => [key, '[redacted]']))
    }
    if (row.config.url) {
      try {
        const url = new URL(row.config.url)
        if (url.username) url.username = '[redacted]'
        if (url.password) url.password = '[redacted]'
        for (const key of url.searchParams.keys()) url.searchParams.set(key, '[redacted]')
        if (url.hash) url.hash = '[redacted]'
        row.config.url = url.toString()
      } catch { row.config.url = '[redacted]' }
    }
  }
  return result
}
