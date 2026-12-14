import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { McpManagement, publicFailure, redactView } from '../management.js'
import { createStatusUpdates } from '../connection-status.js'

async function fixture(t, overrides = {}) {
  const temporary = await realpath(await mkdtemp(join(tmpdir(), 'dsh-mcp-management-')))
  t.after(() => rm(temporary, { recursive: true, force: true }))
  const root = join(temporary, 'project'); await mkdir(root); await mkdir(join(root, '.git'))
  const workspace = { id: 'project-id', title: '测试项目', path: root }
  const roots = new Set(), revocations = [], writes = [], queues = new Map()
  const deps = {
    workspaces: { get: id => id === workspace.id ? workspace : undefined },
    isLocalWorkspace: async () => true,
    isTrusted: async root => roots.has(root), globalNames: () => [],
    connections: () => [], revoke: async root => revocations.push(root),
    saveTrust: async (root, enabled) => enabled ? roots.add(root) : roots.delete(root),
    writeFileAtomic: async (path, text) => { writes.push(path); await writeFile(path, text) },
    async withFileLock(path, operation) {
      const previous = queues.get(path) ?? Promise.resolve()
      const pending = previous.catch(() => {}).then(operation)
      queues.set(path, pending); return pending
    },
    ...overrides,
  }
  const service = new McpManagement(deps)
  return { temporary, root, workspace, service, roots, revocations, writes }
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

test('workspace changes respect names reserved by the Host without managing those servers', async t => {
  const names = []
  const { service, writes } = await fixture(t, { globalNames: () => [...names] })
  const target = { workspaceId: 'project-id', name: 'one' }
  const view = await service.upsertServer({ ...target, config: { ...server, enabled: false }, revision: 'missing' })
  names.push('one', 'two')
  const conflict = { code: 'project-mcp/name-conflict' }
  await assert.rejects(service.upsertServer({ ...target, name: 'two', config: server, revision: view.revision }), conflict)
  await assert.rejects(service.setEnabled({ ...target, enabled: true, revision: view.revision }), conflict)
  assert.equal(writes.length, 1)
  const updated = await service.removeServer({ ...target, revision: view.revision })
  assert.deepEqual(updated.servers, [])
  assert.deepEqual(updated.globalNames, names)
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

test('requests reject extra fields and invalid status types', async t => {
  const { service } = await fixture(t)
  await assert.rejects(service.upsertServer({ workspaceId: 'project-id', name: 'one', config: server, revision: 'missing', trusted: true }), { code: 'project-mcp/bad-request' })
  await assert.rejects(service.removeServer({ scope: 'global', workspaceId: 'project-id', name: 'one', revision: 'missing' }), { code: 'project-mcp/bad-request' })
  await assert.rejects(service.setEnabled({ workspaceId: 'project-id', name: 'one', enabled: 'yes', revision: 'missing' }), { code: 'project-mcp/bad-request' })
})

test('only trusted, stored entries can be probed, including complete disabled entries', async t => {
  const probes = []
  const { service, roots, root } = await fixture(t, {
    async probe(root, config) {
      probes.push({ root, config })
      return { ok: false, stage: 'list', durationMs: 10, closeConfirmed: false, message: 'private', cleanupError: 'private' }
    },
  })
  const workspaceId = 'project-id', name = 'one'
  const view = await service.upsertServer({ workspaceId, name, config: { ...server, enabled: false }, revision: 'missing' })
  const request = { workspaceId, name, revision: view.revision }
  await assert.rejects(service.probeServer(request), { code: 'project-mcp/untrusted' })
  roots.add(root)
  await assert.rejects(service.probeServer({ ...request, config: server }), { code: 'project-mcp/bad-request' })
  await assert.rejects(service.probeServer({ ...request, revision: 'old' }), { code: 'project-mcp/conflict' })
  await assert.rejects(service.probeServer({ ...request, name: 'missing' }), { code: 'project-mcp/not-found' })
  assert.deepEqual(await service.probeServer(request), { ok: false, stage: 'list', durationMs: 10, closeConfirmed: false, cleanupFailed: true })
  assert.deepEqual(probes, [{ root, config: { ...server, cwd: root, serverName: name } }])
  assert.equal((await service.getWorkspace(workspaceId)).servers[0].config.enabled, false)
  const disabled = await service.upsertServer({ workspaceId, name: 'off', config: { enabled: false }, revision: view.revision })
  await assert.rejects(service.probeServer({ ...request, name: 'off', revision: disabled.revision }), { code: 'ERR_MCP_CONFIG' })
  assert.equal(probes.length, 1)
})

test('reconnect validates trust, revision and session membership before applying', async t => {
  const calls = []
  const { service, root, roots } = await fixture(t, {
    sessions: () => [{ sessionId: 'local' }],
    reconcile: async (root, options) => { calls.push({ root, options }); return [{ sessionId: 'local', state: 'queued' }] },
  })
  const workspaceId = 'project-id'
  const { revision } = await service.upsertServer({ workspaceId, name: 'one', config: server, revision: 'missing' })
  const request = { workspaceId, revision, sessionId: 'local' }
  await assert.rejects(service.reconnect(request), { code: 'project-mcp/untrusted' })
  roots.add(root)
  await assert.rejects(service.reconnect({ ...request, sessionId: '' }), { code: 'project-mcp/bad-request' })
  await assert.rejects(service.reconnect({ ...request, sessionId: 'foreign' }), { code: 'project-mcp/session-not-found' })
  await assert.rejects(service.reconnect({ ...request, revision: 'old' }), { code: 'project-mcp/conflict' })
  assert.deepEqual(await service.reconnect(request), { results: [{ sessionId: 'local', state: 'queued' }] })
  assert.deepEqual(calls, [{ root, options: { sessionId: 'local', force: true } }])
})

test('connection subscriptions expose only changes in the selected workspace and respect cancellation', async t => {
  const updates = createStatusUpdates()
  const sessions = []
  const { service } = await fixture(t, { sessions: () => [...sessions], waitForChange: updates.wait })
  const workspaceId = 'project-id'
  const { statusRevision } = await service.getWorkspace(workspaceId)
  const deadline = AbortSignal.timeout(2000)
  const pending = service.watchConnections({ workspaceId, statusRevision }, deadline)
  sessions.push({ sessionId: 'new' })
  updates.changed()
  const next = await pending
  assert.deepEqual(next.sessions, sessions); assert.notEqual(next.statusRevision, statusRevision)
  assert.deepEqual(Object.keys(next).sort(), ['connections', 'sessions', 'statusRevision'])
  const stop = new AbortController()
  const waiting = service.watchConnections({ workspaceId, statusRevision: next.statusRevision }, stop.signal)
  stop.abort()
  await assert.rejects(waiting, { name: 'AbortError' })
})
