import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, writeFile, rm, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'

if (!process.versions.electron || !process.env.DSH_INSTALL_DIR) throw Error('Run with the installed DSH Electron runtime and ELECTRON_RUN_AS_NODE=1.')
const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'))
const { Context } = require('@deepseek-ai/cordis')
const { createScope } = require('@deepseek-ai/dsh-scope')
const { disposeFiber } = await import('../controller.js')
const installation = process.env.DSH_INSTALL_DIR
delete process.env.DSH_INSTALL_DIR
let Plugin
try { Plugin = await import('../index.js') }
finally { process.env.DSH_INSTALL_DIR = installation }
const McpClient = require('@deepseek-ai/dsh-mcp-client')
const { Session, SessionId } = require('@deepseek-ai/dsh-session')
const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mcp-server.mjs')
const directory = await realpath(await mkdtemp(join(tmpdir(), 'dsh-project-mcp-integration-')))
const root = new Context()
const scopes = []
const notices = []
const deadline = setTimeout(() => { console.error('Integration test deadline exceeded'); process.exit(1) }, 45000)
let plugin
let http
let httpRequests = 0
const cancelStartup = new AbortController()
const previousToken = process.env.DSH_LOCAL_MCP_TEST_TOKEN
process.env.DSH_LOCAL_MCP_TEST_TOKEN = 'fixture-token'
try {
  http = createServer(async (request, response) => {
    if (request.method === 'GET') { response.writeHead(405).end(); return }
    if (request.method !== 'POST') { response.writeHead(204).end(); return }
    if (request.url === '/pending') {
      cancelStartup.abort()
      return // Deliberately never answer the first handshake.
    }
    assert.equal(request.headers.authorization, 'Bearer fixture-token')
    httpRequests++
    let text = ''; for await (const chunk of request) text += chunk
    const rpc = JSON.parse(text)
    if (rpc.id === undefined) { response.writeHead(202).end(); return }
    const result = rpc.method === 'initialize'
      ? { protocolVersion: rpc.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'http-fixture', version: '1.0' }, instructions: 'HTTP fixture instructions' }
      : rpc.method === 'tools/list'
        ? { tools: [{ name: 'identity', description: 'HTTP identity', inputSchema: { type: 'object', properties: {} } }] }
        : rpc.method === 'tools/call'
          ? { content: [{ type: 'text', text: JSON.stringify({ marker: 'http' }) }] }
          : {}
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result }))
  })
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve))
  await root.plugin(require('@deepseek-ai/dsh-system-prompt').default, { includeHarnessIdentity: false })
  await root.plugin(require('@deepseek-ai/dsh-tools').default)
  await root.plugin(require('@deepseek-ai/dsh-tool-executor-native'))
  await root.plugin(require('@deepseek-ai/dsh-mcp-resources').default)
  await root.plugin(require('@deepseek-ai/dsh-fs-local').default)
  root.provide('agents', {}) // Exercise the public serial creation event without an LLM driver.
  const projects = await Promise.all(['a', 'b', 'conflict', 'broken', 'http', 'retry', 'empty'].map(async name => {
    const project = join(directory, name)
    await mkdir(join(project, '.dsh'), { recursive: true })
    return project
  }))
  const server = marker => ({ transport: 'stdio', command: process.execPath, args: [fixtures], env: { ELECTRON_RUN_AS_NODE: '1', MCP_FIXTURE_MARKER: marker } })
  async function save(project, servers) { await writeFile(join(project, '.dsh', 'mcp.json'), JSON.stringify({ mcpServers: servers })) }
  await save(projects[0], { same: server('a') })
  await save(projects[1], { same: server('b') })
  await save(projects[2], { global: server('conflict') })
  await save(projects[3], { good: server('rollback'), bad: { transport: 'stdio', command: join(directory, 'missing-executable') } })
  await save(projects[4], { network: { transport: 'streamable-http', url: `http://127.0.0.1:${http.address().port}/mcp`, headers: { Authorization: 'Bearer ${env:DSH_LOCAL_MCP_TEST_TOKEN}' } } })
  await save(projects[5], { codegraph: server('flaky'), other: server('other') })
  await save(projects[6], { codegraph: server('resources-only'), docs: server('resources-only'), other: server('other') })
  const globalFiber = root.plugin(McpClient, { ...server('global'), serverName: 'global', cwd: directory, startupTimeoutMs: 5000, failOnStartupError: true })
  await globalFiber
  plugin = root.plugin(Plugin, { trustedRoots: projects, startupTimeoutMs: 5000, closeTimeoutMs: 1000 })
  await plugin
  assert.equal(plugin.state, 2)
  async function createAgent(project, signal) {
    const notificationLog = Session.create(SessionId(crypto.randomUUID()))
    const a = { session: { id: crypto.randomUUID(), header: { cwd: project } }, inject(message) {
      notificationLog.append('user/message', message, { surfaceOp: 'append' })
      notices.push({ agent: this, text: message.content[0].text })
    } }
    const scope = createScope(root, a); scopes.push(scope); a.ctx = scope.ctx
    await root.serial('agent/created', { agent: a, source: 'startup', signal })
    return a
  }
  async function identity(a, name = 'same') {
    const definition = root.tools.get(`mcp__${name}__identity`, a)
    assert.ok(definition, `${name} tool must exist before creation hook resolves`)
    const value = await definition.execute({}, { agent: a, signal: AbortSignal.timeout(5000) })
    return JSON.parse(value.content[0].text)
  }
  const [a, b] = await Promise.all(projects.slice(0, 2).map(project => createAgent(project)))
  const [ia, ib] = await Promise.all([identity(a), identity(b)])
  assert.equal(ia.marker, 'a'); assert.equal(ib.marker, 'b')
  assert.equal(ia.cwd, projects[0]); assert.equal(ib.cwd, projects[1]); assert.notEqual(ia.pid, ib.pid)
  assert.equal(root.tools.get('mcp__same__identity'), undefined)
  const pa = await root.systemPrompt.assemble({ scope: a }), pb = await root.systemPrompt.assemble({ scope: b })
  assert.ok(pa.sections.some(s => s.text.includes('Workspace fixture: a')))
  assert.ok(!pa.sections.some(s => s.text.includes('Workspace fixture: b')))
  assert.ok(pb.sections.some(s => s.text.includes('Workspace fixture: b')))
  const resource = await root.tools.get('read_mcp_resource', a).execute({ server: 'same', uri: 'fixture://identity' }, { agent: a, signal: AbortSignal.timeout(5000) })
  assert.ok(JSON.stringify(resource).includes('a'))
  const network = await createAgent(projects[4])
  assert.equal((await identity(network, 'network')).marker, 'http')
  assert.ok(httpRequests >= 4)
  const pn = await root.systemPrompt.assemble({ scope: network })
  assert.ok(pn.sections.some(s => s.text.includes('HTTP fixture instructions')))
  assert.ok(!pa.sections.some(s => s.text.includes('HTTP fixture instructions')))
  await save(projects[4], { pending: { transport: 'streamable-http', url: `http://127.0.0.1:${http.address().port}/pending` } })
  const started = performance.now()
  const cancelled = await createAgent(projects[4], cancelStartup.signal)
  assert.ok(cancelStartup.signal.aborted)
  assert.ok(performance.now() - started < 3500, 'cancellation must not wait for the 5s startup timeout')
  assert.equal(notices.some(n => n.agent === cancelled), false)
  assert.equal([...root.registry.get(McpClient).fibers].some(f => f.uid !== null && f.config?.serverName === 'pending'), false)
  const child = await createAgent(projects[0]); assert.equal((await identity(child)).marker, 'a')
  await scopes[0].dispose()
  assert.equal(root.tools.get('mcp__same__identity', a), undefined)
  assert.equal((await identity(b)).marker, 'b')
  const resumed = await createAgent(projects[0]); assert.equal((await identity(resumed)).marker, 'a')
  const conflict = await createAgent(projects[2])
  assert.ok(notices.find(n => n.agent === conflict && n.text.includes('already belong')))
  assert.equal((await identity(conflict, 'global')).marker, 'global')
  const broken = await createAgent(projects[3])
  assert.ok(notices.find(n => n.agent === broken && n.text.includes('failed to initialize')))
  assert.equal(root.tools.get('mcp__good__identity', broken), undefined)
  assert.equal(root.tools.get('mcp__bad__identity', broken), undefined)
  const retry = await createAgent(projects[5])
  const explore = 'mcp__codegraph__codegraph_explore'
  const toolSet = await root.tools.resolve({ agent: retry, signal: AbortSignal.timeout(5000) })
  try {
    const first = await root.systemPrompt.assemble({ scope: retry, toolSet })
    assert.ok(first.tools.some(tool => tool.name === explore), 'first step must include CodeGraph after transient discovery failure')
    assert.ok(first.sections.some(section => section.text.includes(`Prefer ${explore}`)))
    const result = await root.tools.get(explore, retry, toolSet).execute({}, { agent: retry, signal: AbortSignal.timeout(5000) })
    assert.equal(JSON.parse(result.content[0].text).marker, 'flaky')
    assert.ok(!pa.sections.some(section => section.text.includes(explore)))
    assert.equal(notices.some(n => n.agent === retry), false)
    assert.equal((await identity(retry, 'other')).marker, 'other')
  } finally { toolSet.dispose() }
  const empty = await createAgent(projects[6])
  assert.equal((await identity(empty, 'other')).marker, 'other')
  assert.equal(root.tools.get(explore, empty), undefined)
  const fallback = await root.systemPrompt.assemble({ scope: empty })
  assert.ok(fallback.sections.some(section => section.text.includes(`${explore} is unavailable`)))
  assert.ok(!fallback.sections.some(section => section.text.includes(`Prefer ${explore}`)))
  const warnings = notices.filter(n => n.agent === empty)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0].text, /codegraph_explore/)
  assert.doesNotMatch(warnings[0].text, /docs/)
  await disposeFiber(plugin)
  assert.equal(root.tools.get(explore, retry), undefined)
  assert.ok(!(await root.systemPrompt.assemble({ scope: retry })).sections.some(s => s.text.includes(explore)))
  assert.equal(root.tools.get('mcp__same__identity', b), undefined)
  assert.equal(root.tools.get('read_mcp_resource', b), root.tools.get('read_mcp_resource'))
  assert.equal((await identity(b, 'global')).marker, 'global')
  const finalPrompt = await root.systemPrompt.assemble({ scope: b })
  assert.ok(!finalPrompt.sections.some(s => s.text.includes('Workspace fixture: b')))
  assert.throws(() => process.kill(ib.pid, 0), /ESRCH|not found/i)
  console.log('PASS: real DSH MCP startup, independent same-name tools/cwd/processes, scoped resources and instructions, child/resume composition, collision refusal, startup retry and rollback, CodeGraph first-step availability and fallback, Agent disposal, plugin unload and process cleanup.')
} finally {
  if (plugin) await disposeFiber(plugin)
  await Promise.all(scopes.map(scope => scope.dispose()))
  await disposeFiber(root.fiber)
  if (http) { http.closeAllConnections(); await new Promise(resolve => http.close(resolve)) }
  if (previousToken === undefined) delete process.env.DSH_LOCAL_MCP_TEST_TOKEN
  else process.env.DSH_LOCAL_MCP_TEST_TOKEN = previousToken
  clearTimeout(deadline)
  await rm(directory, { recursive: true, force: true })
}
