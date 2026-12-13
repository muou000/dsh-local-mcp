import { createHash } from 'node:crypto'
import { lstat, mkdir, realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { ConfigError, MAX_CONFIG_BYTES, SERVER_NAME, discoverConfig, parseConfigDocument, readConfigText, validateConfigDocument } from './config.js'

const LIFECYCLE_KEYS = ['startupTimeoutMs', 'toolCallTimeoutMs', 'closeTimeoutMs', 'reconnect']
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
function pickDefined(config, keys) {
  return Object.fromEntries(keys.filter(key => config?.[key] !== undefined).map(key => [key, config[key]]))
}
function compactGlobal(config) {
  const transport = config.transport === 'stdio' ? ['command', 'args', 'env', 'cwd'] : ['url', 'headers']
  return pickDefined(config, ['transport', 'enabled', ...LIFECYCLE_KEYS, ...transport])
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
      connections: this.deps.connections(location.root), registered: [],
    }
  }

  getGlobal() {
    const global = this.deps.global.read()
    const status = new Map(global.statuses.map(row => [row.name, row.status]))
    return {
      workspaceId: null, workspaceName: '全局 MCP', root: '', path: global.path,
      exists: true, trusted: true, writable: true, revision: global.revision,
      servers: Object.entries(global.servers).map(([name, config]) => ({
        name, config: compactGlobal(config), status: status.get(name),
        inherited: own(global.base, name), deletable: !own(global.base, name),
      })),
      inherited: null, globalNames: Object.keys(global.servers), connections: [],
      registered: global.statuses.filter(row => !own(global.servers, row.name)).map(row => ({ name: row.name, status: row.status, readOnly: true })),
    }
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
    if (await this.deps.isTrusted(location.root)) await this.deps.prepareBlank?.(location.root)
    return this.getWorkspace(request.workspaceId, signal)
  }

  scope(request) {
    if (request.scope !== undefined && !['workspace', 'global'].includes(request.scope)) fail('bad-request', '不支持的配置范围。')
    if (request.scope === 'global' && request.workspaceId !== undefined) fail('bad-request', '全局配置不能包含工作区标识。')
    return request.scope === 'global'
  }

  async upsertServer(request, signal) {
    fields(request, ['scope', 'workspaceId', 'originalName', 'name', 'config', 'revision'])
    serverName(request.name)
    if (request.originalName !== undefined) serverName(request.originalName)
    if (!object(request.config)) fail('bad-request', '服务器配置必须是 JSON 对象。')
    const config = detached(request.config)
    if (this.scope(request)) {
      const global = this.deps.global.read()
      const original = request.originalName
      this.checkGlobalRevision(request.revision, global)
      if (original && !own(global.servers, original)) fail('not-found', '服务已被移除，请刷新后重试。')
      if (original && original !== request.name && own(global.base, original)) fail('inherited', '继承的全局服务不能改名。可禁用它，再新增服务。')
      if (request.name !== original && (own(global.servers, request.name) || global.statuses.some(row => row.name === request.name))) {
        fail('name-conflict', '服务名已被全局或插件注册的服务占用。')
      }
      // Preserve native lifecycle options the compact editor does not change.
      const previous = original ? global.servers[original] : undefined
      const next = { ...pickDefined(previous, LIFECYCLE_KEYS), ...config }
      const ops = [{ op: 'set', path: ['servers', request.name], value: next }]
      if (original && original !== request.name) ops.push({ op: 'unset', path: ['servers', original] })
      await this.deps.global.mutate(ops, request.revision)
      return this.getGlobal()
    }
    if (this.deps.globalNames().includes(request.name)) fail('name-conflict', '此名称已用于全局 MCP，请为项目服务使用不同名称。')
    return this.mutateWorkspace(request, servers => {
      if (request.originalName && !own(servers, request.originalName)) fail('not-found', '服务已被移除，请刷新后重试。')
      if (request.name !== request.originalName && own(servers, request.name)) fail('name-conflict', '项目中已存在同名服务。')
      if (request.originalName && request.originalName !== request.name) delete servers[request.originalName]
      Object.defineProperty(servers, request.name, { value: config, writable: true, enumerable: true, configurable: true })
    }, signal)
  }

  checkGlobalRevision(expected, current) {
    if (!Number.isSafeInteger(expected) || expected !== current.revision) fail('conflict', '全局配置已改变，请刷新后重新编辑。')
  }

  async removeServer(request, signal) {
    fields(request, ['scope', 'workspaceId', 'name', 'revision']); serverName(request.name)
    if (this.scope(request)) {
      const global = this.deps.global.read(); this.checkGlobalRevision(request.revision, global)
      if (!own(global.servers, request.name)) fail('not-found', '无法删除插件注册或已不存在的服务。')
      if (own(global.base, request.name)) fail('inherited', '此服务来自继承配置，请使用停用操作。')
      await this.deps.global.mutate([{ op: 'unset', path: ['servers', request.name] }], request.revision)
      return this.getGlobal()
    }
    return this.mutateWorkspace(request, servers => {
      if (!own(servers, request.name)) fail('not-found', '服务已被移除，请刷新后重试。')
      delete servers[request.name]
    }, signal)
  }

  async setEnabled(request, signal) {
    fields(request, ['scope', 'workspaceId', 'name', 'enabled', 'revision']); serverName(request.name)
    if (typeof request.enabled !== 'boolean') fail('bad-request', '启用状态必须为布尔值。')
    if (this.scope(request)) {
      const global = this.deps.global.read(); this.checkGlobalRevision(request.revision, global)
      if (!own(global.servers, request.name)) fail('not-found', '插件注册的服务只能由其所属插件管理。')
      await this.deps.global.mutate([{ op: 'set', path: ['servers', request.name, 'enabled'], value: request.enabled }], request.revision)
      return this.getGlobal()
    }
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
    else await this.deps.prepareBlank?.(location.root)
    return this.getWorkspace(request.workspaceId, signal)
  }
}

export function publicFailure(error) {
  if (error instanceof ManagementError) return { code: error.code, message: error.message, details: {} }
  if (error instanceof ConfigError) return { code: 'project-mcp/invalid-config', message: `${error.message}${error.path ? ` (${error.path})` : ''}`, details: {} }
  if (error?.code === 'SETTINGS_CONFLICT') return { code: 'project-mcp/conflict', message: '全局配置已改变，请刷新后重试。', details: {} }
  if (['ENOENT', 'ENOTDIR'].includes(error?.code)) return { code: 'project-mcp/workspace-unavailable', message: '工作区目录或配置文件已不存在，请刷新后重试。', details: {} }
  if (['EACCES', 'EPERM'].includes(error?.code)) return { code: 'project-mcp/permission', message: '无法访问配置文件，请检查目录权限。', details: {} }
  return { code: 'project-mcp/operation-failed', message: 'MCP 配置操作失败，请检查配置字段和 Host 日志后重试。', details: {} }
}

/** Agent read results do not echo literal environment or header credentials. */
export function redactView(view) {
  const result = structuredClone(view)
  for (const row of [...result.servers, ...(result.inherited?.servers ?? []), ...(result.registered ?? [])]) {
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
