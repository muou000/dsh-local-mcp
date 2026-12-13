import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { McpManagement, publicFailure, redactView } from '../management.js'

async function fixture(t, overrides = {}) {
  const temporary = await realpath(await mkdtemp(join(tmpdir(), 'dsh-mcp-management-')))
  t.after(() => rm(temporary, { recursive: true, force: true }))
  const root = join(temporary, 'project'); await mkdir(root); await mkdir(join(root, '.git'))
  const workspace = { id: 'project-id', title: '测试项目', path: root }
  const roots = new Set(), revocations = [], writes = [], queues = new Map()
  let global = { revision: 1, path: 'profile-config', servers: {}, base: {}, statuses: [] }
  const deps = {
    workspaces: { get: id => id === workspace.id ? workspace : undefined },
    isLocalWorkspace: async () => true,
    isTrusted: async root => roots.has(root), globalNames: () => global.statuses.map(row => row.name),
    connections: () => [], revoke: async root => revocations.push(root),
    saveTrust: async (root, enabled) => enabled ? roots.add(root) : roots.delete(root),
    writeFileAtomic: async (path, text) => { writes.push(path); await writeFile(path, text) },
    async withFileLock(path, operation) {
      const previous = queues.get(path) ?? Promise.resolve()
      const pending = previous.catch(() => {}).then(operation)
      queues.set(path, pending); return pending
    },
    global: {
      read: () => structuredClone(global),
      async mutate(ops, expected) {
        assert.equal(expected, global.revision)
        for (const op of ops) {
          const [, name, field] = op.path
          if (op.op === 'unset') delete global.servers[name]
          else if (field) global.servers[name][field] = op.value
          else global.servers[name] = structuredClone(op.value)
        }
        global.revision++
        global.statuses = Object.entries(global.servers).map(([name, config]) => ({ name, status: { state: config.enabled === false ? 'disabled' : 'connected' } }))
      },
    },
    ...overrides,
  }
  const service = new McpManagement(deps)
  return { temporary, root, workspace, service, roots, revocations, writes, setGlobal: value => { global = value }, getGlobal: () => global }
}
const server = { transport: 'stdio', command: 'node', args: ['server.mjs'], env: { TOKEN: '${credential:API_TOKEN}' } }

test('workspace CRUD roundtrip preserves templates and other entries', async t => {
  const { service, root, writes } = await fixture(t)
  let view = await service.getWorkspace('project-id')
  assert.equal(view.revision, 'missing'); assert.equal(view.exists, false); assert.equal(view.trusted, false)
  view = await service.upsertServer({ workspaceId: 'project-id', name: 'one', config: server, revision: view.revision })
  assert.equal(view.servers[0].config.env.TOKEN, '${credential:API_TOKEN}')
  view = await service.upsertServer({ workspaceId: 'project-id', name: 'two', config: { transport: 'streamable-http', url: 'https://example.invalid/mcp' }, revision: view.revision })
  view = await service.upsertServer({ workspaceId: 'project-id', originalName: 'one', name: 'renamed', config: { ...server, cwd: 'src' }, revision: view.revision })
  assert.deepEqual(new Set(view.servers.map(row => row.name)), new Set(['renamed', 'two']))
  view = await service.setEnabled({ workspaceId: 'project-id', name: 'renamed', enabled: false, revision: view.revision })
  assert.equal(view.servers.find(row => row.name === 'renamed').config.enabled, false)
  view = await service.removeServer({ workspaceId: 'project-id', name: 'two', revision: view.revision })
  assert.equal(view.servers.length, 1)
  assert.deepEqual(JSON.parse(await readFile(join(root, '.dsh', 'mcp.json'), 'utf8')).mcpServers.renamed.env, server.env)
  assert.ok(writes.every(path => path === join(root, '.dsh', 'mcp.json')))
})

test('stale and concurrent saves never overwrite the newer configuration', async t => {
  const { service } = await fixture(t)
  const results = await Promise.allSettled(['a', 'b'].map(name => service.upsertServer({ workspaceId: 'project-id', name, config: server, revision: 'missing' })))
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
  assert.equal(results.find(result => result.status === 'rejected').reason.code, 'project-mcp/conflict')
  assert.equal((await service.getWorkspace('project-id')).servers.length, 1)
})

test('invalid changes and duplicate names leave the complete document untouched', async t => {
  const { service, root } = await fixture(t)
  const view = await service.upsertServer({ workspaceId: 'project-id', name: 'one', config: server, revision: 'missing' })
  const before = await readFile(join(root, '.dsh', 'mcp.json'), 'utf8')
  for (const request of [
    { name: 'one', config: server },
    { name: '../escape', config: server },
    { name: 'two', config: { transport: 'stdio', url: 'https://example.invalid' } },
    { name: 'two', config: { ...server, arbitrary: true } },
  ]) await assert.rejects(service.upsertServer({ workspaceId: 'project-id', revision: view.revision, ...request }))
  assert.equal(await readFile(join(root, '.dsh', 'mcp.json'), 'utf8'), before)
})

test('UI-only trust is explicit, revocation closes connections, CRUD never trusts implicitly', async t => {
  const { service, root, roots, revocations } = await fixture(t)
  await service.upsertServer({ workspaceId: 'project-id', name: 'one', config: server, revision: 'missing' })
  assert.equal(roots.size, 0)
  await assert.rejects(service.setTrusted({ workspaceId: 'project-id', trusted: true }), { code: 'project-mcp/user-only' })
  const trusted = await service.setTrusted({ workspaceId: 'project-id', trusted: true }, { user: true })
  assert.equal(trusted.trusted, true); assert.ok(roots.has(root))
  await service.setTrusted({ workspaceId: 'project-id', trusted: false }, { user: true })
  assert.deepEqual(revocations, [root]); assert.equal(roots.size, 0)
})

test('remote and removed workspaces cannot read, save or grant trust', async t => {
  const { service, writes, roots } = await fixture(t, { isLocalWorkspace: async () => false })
  await assert.rejects(service.getWorkspace('missing'), { code: 'project-mcp/workspace-not-found' })
  await assert.rejects(service.getWorkspace('project-id'), { code: 'project-mcp/remote-workspace' })
  await assert.rejects(service.upsertServer({ workspaceId: 'project-id', name: 'one', config: server, revision: 'missing' }))
  await assert.rejects(service.setTrusted({ workspaceId: 'project-id', trusted: true }, { user: true }))
  assert.equal(writes.length, 0); assert.equal(roots.size, 0)
})

test('parent configuration is shown read-only while local edits create a separate document', async t => {
  const { service, root, workspace } = await fixture(t)
  // This workspace deliberately sits outside a repository boundary.
  await rm(join(root, '.git'), { recursive: true })
  await mkdir(join(workspace.path, '..', '.dsh'))
  const parentPath = join(workspace.path, '..', '.dsh', 'mcp.json')
  const parent = `${JSON.stringify({ mcpServers: { parent: server } })}\n`
  await writeFile(parentPath, parent)
  const view = await service.getWorkspace('project-id')
  assert.equal(view.inherited.servers[0].name, 'parent'); assert.equal(view.servers.length, 0)
  const saved = await service.upsertServer({ workspaceId: 'project-id', name: 'child', config: server, revision: view.revision })
  assert.equal(saved.inherited, null); assert.equal(saved.servers[0].name, 'child')
  assert.equal(await readFile(parentPath, 'utf8'), parent)
})

test('global paths preserve native timeouts and use revisioned Settings-style mutations', async t => {
  const { service, setGlobal, getGlobal } = await fixture(t)
  setGlobal({ revision: 5, path: 'profile', base: {}, servers: { one: { ...server, startupTimeoutMs: 7654, reconnect: { enabled: false } } }, statuses: [{ name: 'one', status: { state: 'connected' } }] })
  let view = service.getGlobal()
  view = await service.upsertServer({ scope: 'global', originalName: 'one', name: 'renamed', config: { transport: 'streamable-http', url: 'https://example.invalid/mcp' }, revision: view.revision })
  assert.equal(getGlobal().servers.one, undefined)
  assert.equal(getGlobal().servers.renamed.startupTimeoutMs, 7654)
  assert.deepEqual(getGlobal().servers.renamed.reconnect, { enabled: false })
  view = await service.setEnabled({ scope: 'global', name: 'renamed', enabled: false, revision: view.revision })
  assert.equal(view.servers[0].config.enabled, false)
  await assert.rejects(service.removeServer({ scope: 'global', name: 'renamed', revision: 5 }), { code: 'project-mcp/conflict' })
  view = await service.removeServer({ scope: 'global', name: 'renamed', revision: view.revision })
  assert.equal(view.servers.length, 0)
})

test('global names remain occupied while the native status list is catching up', async t => {
  const { service, setGlobal, getGlobal } = await fixture(t)
  const servers = { first: server, reserved: { ...server, enabled: false } }
  setGlobal({ revision: 3, servers, base: {}, statuses: [] })
  for (const originalName of [undefined, 'first']) {
    await assert.rejects(service.upsertServer({ scope: 'global', originalName, name: 'reserved', config: server, revision: 3 }), { code: 'project-mcp/name-conflict' })
  }
  assert.equal(getGlobal().revision, 3)
  assert.equal(getGlobal().servers.reserved.enabled, false)
})

test('view metadata does not count against the document limit after a successful save', async t => {
  const { service, root } = await fixture(t, { connections: () => [{ sessionId: 'x'.repeat(512) }] })
  const config = { ...server, env: { LARGE: '' } }
  const document = { mcpServers: { one: config } }
  config.env.LARGE = 'x'.repeat(1024 * 1024 - Buffer.byteLength(JSON.stringify(document, null, 2)) - 1)
  const view = await service.upsertServer({ workspaceId: 'project-id', name: 'one', config, revision: 'missing' })
  assert.equal(redactView(view).servers[0].config.env.LARGE, '[redacted]')
  await assert.rejects(service.upsertServer({ workspaceId: 'project-id', name: 'two', config: server, revision: view.revision }), { code: 'project-mcp/too-large' })
  assert.equal((await readFile(join(root, '.dsh', 'mcp.json'))).length, 1024 * 1024)
})

test('inherited and plugin-registered global entries keep their ownership rules', async t => {
  const { service, setGlobal } = await fixture(t)
  setGlobal({ revision: 1, path: 'profile', base: { inherited: server }, servers: { inherited: server }, statuses: [{ name: 'inherited', status: { state: 'connected' } }, { name: 'plugin', status: { state: 'connected' } }] })
  const view = service.getGlobal()
  assert.equal(view.servers[0].deletable, false)
  assert.equal(view.registered[0].name, 'plugin')
  await assert.rejects(service.removeServer({ scope: 'global', name: 'inherited', revision: 1 }), { code: 'project-mcp/inherited' })
  await assert.rejects(service.upsertServer({ scope: 'global', originalName: 'inherited', name: 'renamed', config: server, revision: 1 }), { code: 'project-mcp/inherited' })
  await assert.rejects(service.upsertServer({ scope: 'global', name: 'plugin', config: server, revision: 1 }), { code: 'project-mcp/name-conflict' })
  await assert.rejects(service.setEnabled({ scope: 'global', name: 'plugin', enabled: false, revision: 1 }), { code: 'project-mcp/not-found' })
  await assert.rejects(service.upsertServer({ workspaceId: 'project-id', name: 'plugin', config: server, revision: 'missing' }), { code: 'project-mcp/name-conflict' })
})

test('management failures and agent projections do not echo literal secrets', async t => {
  const { service } = await fixture(t)
  const view = await service.upsertServer({ workspaceId: 'project-id', name: 'one', config: { ...server, env: { A: 'literal-secret ${credential:API_TOKEN}' } }, revision: 'missing' })
  const projected = redactView(view)
  assert.equal(projected.servers[0].config.env.A, '[redacted]')
  assert.equal(view.servers[0].config.env.A, 'literal-secret ${credential:API_TOKEN}')
  assert.doesNotMatch(publicFailure(Error('literal-secret')).message, /literal-secret/)
  const http = redactView({ ...view, servers: [{ name: 'http', config: { url: 'https://user:password@example.invalid/mcp?token=literal-secret#access_token=fragment-secret' } }] })
  assert.doesNotMatch(JSON.stringify(http), /literal-secret|fragment-secret|password/)
})

test('requests reject extra fields, unsupported scopes and invalid status types', async t => {
  const { service } = await fixture(t)
  await assert.rejects(service.upsertServer({ workspaceId: 'project-id', name: 'one', config: server, revision: 'missing', trusted: true }), { code: 'project-mcp/bad-request' })
  await assert.rejects(service.removeServer({ scope: 'other', workspaceId: 'project-id', name: 'one', revision: 'missing' }), { code: 'project-mcp/bad-request' })
  await assert.rejects(service.setEnabled({ workspaceId: 'project-id', name: 'one', enabled: 'yes', revision: 'missing' }), { code: 'project-mcp/bad-request' })
})
