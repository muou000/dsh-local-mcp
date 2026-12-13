import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, realpath, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
const { Context } = require('@deepseek-ai/cordis')
const { createScope } = require('@deepseek-ai/dsh-scope')
const { installConnection } = require('@deepseek-ai/dsh-client-connection/client')
const { disposeFiber } = await import('../controller.js')
const repo = dirname(dirname(fileURLToPath(import.meta.url)))
const temporary = await realpath(await mkdtemp(join(tmpdir(), 'dsh-mcp-ui-integration-')))
const workspaceRoot = join(temporary, 'workspace')
await mkdir(workspaceRoot); await mkdir(join(workspaceRoot, '.git'))
const workspace = { id: 'ui-workspace', title: 'UI integration workspace', path: workspaceRoot, sessionIds: [] }
const host = new Context(), client = new Context(), scopes = []
host.provide('agents', { currentInitiator: () => undefined, list: () => [], turnBoundaryOf: session => ({ lastTurn: session.lastTurn }) })
host.provide('sessionProjections', {
  async register() {
    return { stateOf: () => ({ sections: [], complete: false, needsRebuild: false }), async dispose() {} }
  },
})
const deadline = setTimeout(() => { console.error('Management integration deadline exceeded'); process.exit(1) }, 45000)
let policyMode = 'danger-full-access'
try {
  await host.plugin(require('@deepseek-ai/dsh-system-prompt').default, { includeHarnessIdentity: false })
  await host.plugin(require('@deepseek-ai/dsh-tools').default)
  await host.plugin(require('@deepseek-ai/dsh-tool-registry-native'))
  await host.plugin(require('@deepseek-ai/dsh-mcp-resources').default)
  await host.plugin(require('@deepseek-ai/dsh-fs-local').default)
  host.provide('workspaceRegistry', { get: id => id === workspace.id ? workspace : undefined, list: () => [workspace] })
  host.provide('sandboxPolicy', { resolve: () => ({ mode: policyMode, workspaceRoot }) })
  await host.plugin(require('@deepseek-ai/dsh-client-connection'))
  await host.plugin(require('@deepseek-ai/cordis-plugin-loader').default, { baseUrl: pathToFileURL(join(process.env.DSH_INSTALL_DIR, 'package.json')).href })
  // Only this plugin can persist trust, and only in the test directory.
  host.provide('configEditor', {
    async edit(entry, change) {
      assert.equal(entry.options.id, 'test-project-mcp')
      const next = change(structuredClone(entry.options.config ?? {}))
      assert.equal(typeof next?.then, 'undefined', 'ConfigEditor change must be synchronous')
      entry.fiber.resolveConfig(next)
      await writeFile(join(temporary, 'profile-state.json'), JSON.stringify({ id: entry.options.id, config: next }))
      await entry.update({ config: next })
    },
  })
  const pluginId = await host.loader.create({ id: 'test-project-mcp', name: pathToFileURL(join(repo, 'index.js')).href, config: { trustedRoots: [] } })
  const pluginEntry = host.loader.resolve(pluginId)
  await host.loader.await()
  assert.equal(pluginEntry.fiber.state, 2)
  const tool = host.tools.get('project_mcp_manage')
  assert.ok(tool, 'real ToolService must accept the registered output contract')
  const dispatch = host.connection.createSharedFetchHandler('/api')
  installConnection(client, { transport: { ownsHost: true, fetch: (path, init) => dispatch.fetch(new Request(new URL(String(path), 'http://dsh.internal/'), init), host.connection.browserPeer) } })
  async function call(method, payload) {
    const result = await client.connection.rpc.call('/api', `dsh-local-mcp/manage/${method}`, payload, AbortSignal.timeout(10000))
    if (!result.ok) throw Object.assign(Error(result.error.message), { code: result.error.code })
    return result.value
  }
  const initial = await call('getWorkspace', { workspaceId: workspace.id })
  assert.equal(initial.exists, false); assert.equal(initial.trusted, false)
  const removed = await dispatch.fetch(new Request('http://dsh.internal/api/dsh-local-mcp/manage/getGlobal', { method: 'POST' }), host.connection.browserPeer)
  assert.equal(removed.status, 404, 'the old global route must not exist while the plugin is active')
  assert.equal(Object.hasOwn(tool.parameters.properties, 'scope'), false)
  assert.deepEqual(tool.parameters.required, ['action', 'workspaceId'])
  async function openEmptyAgent() {
    const agent = {
      session: { id: crypto.randomUUID(), header: { cwd: workspaceRoot }, lastTurn: 0 },
      notices: [], inject(message) { this.notices.push(message) },
      runMaintenance(task) { return task(new AbortController().signal) },
    }
    const scope = createScope(host, agent); agent.ctx = scope.ctx; scopes.push(scope)
    await host.serial('agent/created', { agent, source: 'startup' })
    return agent
  }
  const blank = await openEmptyAgent(), active = await openEmptyAgent()
  active.session.lastTurn = 1
  const server = { transport: 'stdio', command: process.execPath, args: [join(repo, 'test/fixtures/mcp-server.mjs')], env: { ELECTRON_RUN_AS_NODE: '1', MCP_FIXTURE_MARKER: 'ui-api' } }
  const legacy = { scope: 'global', workspaceId: workspace.id, name: 'legacy', config: server, revision: initial.revision }
  await assert.rejects(call('upsertServer', legacy), { code: 'project-mcp/bad-request' })
  await assert.rejects(tool.execute({ action: 'upsert', ...legacy }, { agent: blank, signal: AbortSignal.timeout(10000) }), /不支持/)
  assert.equal((await call('getWorkspace', { workspaceId: workspace.id })).exists, false)
  let view = await call('upsertServer', { workspaceId: workspace.id, name: 'project', config: server, revision: initial.revision })
  assert.equal(view.servers[0].name, 'project')
  assert.equal(host.tools.get('mcp__project__identity', blank), undefined, 'saving does not grant trust')
  assert.equal(JSON.parse(await readFile(view.path, 'utf8')).mcpServers.project.command, process.execPath)
  await assert.rejects(call('removeServer', { workspaceId: workspace.id, name: 'project', revision: initial.revision }), { code: 'project-mcp/conflict' })
  const uid = pluginEntry.fiber.uid
  view = await call('setTrusted', { workspaceId: workspace.id, trusted: true })
  assert.equal(view.trusted, true); assert.equal(pluginEntry.fiber.uid, uid, 'volatile trust must not dispose its RPC service')
  assert.ok(host.tools.get('mcp__project__identity', blank), 'a blank Agent must pick up newly trusted configuration before its first turn')
  assert.deepEqual(blank.notices, [])
  assert.equal(view.connections.find(row => row.sessionId === blank.session.id).toolCount, 1)
  assert.equal(host.tools.get('mcp__project__identity', active), undefined, 'never change a conversation already in progress')
  const agent = { session: { id: crypto.randomUUID(), header: { cwd: workspaceRoot } }, inject(message) { assert.equal(message.role, 'user') } }
  const scope = createScope(host, agent); agent.ctx = scope.ctx; scopes.push(scope)
  await host.serial('agent/created', { agent, source: 'startup' })
  assert.ok(host.tools.get('mcp__project__identity', agent))
  view = await call('getWorkspace', { workspaceId: workspace.id })
  assert.ok(view.connections.some(row => row.serverName === 'project' && row.state === 'connected'))
  const projected = await tool.execute({ action: 'read', workspaceId: workspace.id }, { agent, signal: AbortSignal.timeout(10000) })
  assert.equal(projected.servers[0].config.env.MCP_FIXTURE_MARKER, '[redacted]')
  policyMode = 'read-only'
  await assert.rejects(tool.execute({ action: 'remove', workspaceId: workspace.id, name: 'project', revision: view.revision }, { agent, signal: AbortSignal.timeout(10000) }), /只读/)
  policyMode = 'workspace-write'
  // The tool and GUI route both mutate the same file/revisioned service.
  view = await tool.execute({ action: 'set_enabled', workspaceId: workspace.id, name: 'project', enabled: false, revision: view.revision }, { agent, signal: AbortSignal.timeout(10000) })
  assert.equal((await call('getWorkspace', { workspaceId: workspace.id })).servers[0].config.enabled, false)
  await assert.rejects(tool.execute({ action: 'setTrusted', workspaceId: workspace.id }, { agent, signal: AbortSignal.timeout(10000) }), /不支持/)
  view = await call('setTrusted', { workspaceId: workspace.id, trusted: false })
  assert.equal(view.trusted, false); assert.equal(view.connections.length, 0)
  assert.equal(host.tools.get('mcp__project__identity', agent), undefined)
  assert.equal(host.tools.get('mcp__project__identity', blank), undefined)
  view = await call('setTrusted', { workspaceId: workspace.id, trusted: true })
  assert.equal(view.connections.length, 0, 'disabled servers stay disabled after re-granting trust')
  view = await call('setEnabled', { workspaceId: workspace.id, name: 'project', enabled: true, revision: view.revision })
  assert.ok(host.tools.get('mcp__project__identity', blank), 'a trusted save may prepare a blank Agent again')
  assert.equal(host.tools.get('mcp__project__identity', active), undefined)
  await call('setTrusted', { workspaceId: workspace.id, trusted: false })

  const foreign = host.connection.createPeer({ principal: { kind: 'integration-guest' } })
  const denied = await dispatch.fetch(new Request('http://dsh.internal/api/dsh-local-mcp/manage/getWorkspace', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'client-request', rpcId: 'deny', method: 'dsh-local-mcp/manage/getWorkspace', payload: { workspaceId: workspace.id } }) }), foreign)
  assert.equal(denied.status, 403)
  await foreign.dispose()
  await disposeFiber(pluginEntry.fiber)
  assert.equal(host.tools.get('project_mcp_manage'), undefined)
  const gone = await dispatch.fetch(new Request('http://dsh.internal/api/dsh-local-mcp/manage/getWorkspace', { method: 'POST' }), host.connection.browserPeer)
  assert.equal(gone.status, 404)
  console.log('PASS: real Connection client/owner RPC, native Tools output, workspace CRUD/status, atomic persistence, revision conflicts, blank-session setup, revocation and re-grant, tool/UI parity, read-only denial and endpoint teardown. Profile persistence stayed in an isolated test directory.')
} finally {
  await Promise.all(scopes.map(scope => scope.dispose()))
  await disposeFiber(client.fiber)
  await disposeFiber(host.fiber)
  clearTimeout(deadline)
  await rm(temporary, { recursive: true, force: true })
}
