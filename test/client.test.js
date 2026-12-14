import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

// Exercise form helpers and handlers from the classic script without React or a Host.
const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const helpers = client.slice(client.indexOf('function serverDraft('), client.indexOf('function Editor('))
const { serverDraft, draftChanged, buildServer } = runInNewContext(`${helpers}\n({ serverDraft, draftChanged, buildServer })`, { URL })
const uiHelpers = client.slice(client.indexOf('function translatedState('), client.indexOf('function serverDraft('))
const helperContext = {
  AbortController,
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  Map,
  URL,
}
const ui = runInNewContext(`${uiHelpers}\n({ translatedState, selectableSessions, mainViewSession, sessionOptionLabel, preferredSessionId, canApplySessions, canProbeServer, reconnectPayload, mergeWatchSnapshot, connectionToolDetails, visibilityKey, probeSummary, applyOutcomeSummary, createApi })`, helperContext)
const t = key => key
const row = { name: 'local', config: { transport: 'stdio', command: 'node', args: ['one'] } }

test('trust and revocation act immediately, while deletion requires confirmation', () => {
  const handlers = client.slice(client.indexOf('const toggleTrust ='), client.indexOf('const stale ='))
  const snapshot = { trusted: false, revision: 'v1' }
  const calls = []
  const context = {
    snapshot, confirmation: null, setError() {}, setNotice() {},
    setConfirmation(value) { context.confirmation = value },
    mutate(...args) { calls.push(structuredClone(args)) },
  }
  const actions = runInNewContext(handlers + '({ toggleTrust, requestDelete, confirmDelete })', context)
  actions.toggleTrust()
  snapshot.trusted = true
  actions.toggleTrust()
  assert.equal(context.confirmation, null)
  actions.requestDelete(row)
  assert.deepEqual(calls, [
    ['setTrusted', { trusted: true }, 'trustSaved'],
    ['setTrusted', { trusted: false }, 'trustRemoved'],
  ])
  actions.confirmDelete()
  assert.deepEqual(calls[2], ['removeServer', { name: row.name, revision: 'v1' }, 'removed'])
})

test('refresh can reuse a draft only when its workspace server is unchanged', () => {
  const draft = serverDraft(row, 'v1')
  draft.command = 'other'
  const fresh = { servers: [structuredClone(row)], revision: 'v2' }
  assert.equal(draftChanged(draft, fresh), false)
  assert.equal(buildServer(draft, fresh, t).config.command, 'other')
  assert.equal(row.config.command, 'node')
  for (const servers of [[], [{ ...row, config: { ...row.config, command: 'changed' } }]]) {
    assert.equal(draftChanged(draft, { ...fresh, servers }), true)
  }
  assert.equal(draftChanged(serverDraft(null, 'v1'), fresh), false)
})

test('editing a disabled HTTP placeholder preserves its URL and headers', () => {
  const config = { enabled: false, url: 'https://example.test', headers: { Accept: 'application/json' } }
  const draft = serverDraft({ name: 'remote', config }, 'v1')
  const saved = buildServer(draft, { servers: [] }, t)
  assert.equal(saved.config.transport, 'streamable-http')
  assert.equal(saved.config.url, config.url)
  assert.equal(saved.config.headers.Accept, config.headers.Accept)
  assert.equal(saved.config.enabled, false)
})

test('editor refuses invalid maps, ambiguous URLs and reserved server names', () => {
  const draft = serverDraft(row, 'v1')
  const snapshot = { servers: [row, { name: 'other' }], globalNames: ['plugin'] }
  for (const [change, error] of [
    [{ name: 'other' }, /duplicateName/],
    [{ name: 'plugin' }, /globalConflict/],
    [{ env: '[1]' }, /invalidMap/],
    [{ transport: 'streamable-http', url: 'https://example.test', headers: '{"x":42}' }, /invalidMap/],
    [{ transport: 'streamable-http', url: 'https:example.test' }, /requiredUrl/],
  ]) assert.throws(() => buildServer({ ...draft, ...change }, snapshot, t), error)
})

test('session picker uses Host sessions even without existing connections and applies explicitly', () => {
  const sessions = ui.selectableSessions([{ sessionId: 'with-connection', state: 'connected' }, { sessionId: 'idle-agent', state: 'idle' }, {}, null])
  assert.deepEqual(JSON.parse(JSON.stringify(sessions.map(session => session.sessionId))), ['with-connection', 'idle-agent'])
  assert.equal(ui.translatedState({ state: 'queued' }, t), 'stateQueued')
  assert.equal(ui.canApplySessions(true, sessions), true)
  assert.equal(ui.canApplySessions(false, sessions), false)
  assert.equal(ui.canApplySessions(true, []), false)
  assert.deepEqual(JSON.parse(JSON.stringify(ui.reconnectPayload('idle-agent', 'rev-7'))), { revision: 'rev-7', sessionId: 'idle-agent' })
  assert.deepEqual(JSON.parse(JSON.stringify(ui.reconnectPayload(undefined, 'rev-7'))), { revision: 'rev-7' })
})

test('current client session uses the unique main-view retain and its title', () => {
  const current = { id: 'current-id', title: 'Review notes', retainedBy: { mainView: 1 } }
  const other = { id: 'other-id', title: 'Build', retainedBy: { mainView: 0 } }
  assert.equal(ui.mainViewSession({ [current.id]: current, [other.id]: other }), current)
  assert.equal(ui.mainViewSession({ [current.id]: current, another: { ...other, id: 'another', retainedBy: { mainView: 1 } } }), undefined)
  const sessions = [{ sessionId: current.id }, { sessionId: other.id }]
  assert.equal(ui.preferredSessionId('', current.id, sessions, false), current.id)
  assert.equal(ui.preferredSessionId(other.id, current.id, sessions, true), other.id)
  assert.equal(ui.preferredSessionId(current.id, current.id, [{ sessionId: other.id }], false), '')
  const label = ui.sessionOptionLabel(sessions[0], { [current.id]: current }, current.id, 0, (key, values) => `${key}:${values.title || values.number}`)
  assert.equal(label, 'currentSessionOption:Review notes')
  assert.match(client, /props\.useSessions\(state => state\.byId\)/)
  assert.match(client, /onClick: applyCurrent/)
})

test('live status merges only sessions and connections, preserving configuration state', () => {
  const current = { workspaceId: 'workspace', revision: 'config-rev', statusRevision: 'status-1', trusted: true,
    servers: [{ name: 'local' }], inherited: { path: 'parent.json' } }
  const next = ui.mergeWatchSnapshot(current, { statusRevision: 'status-2', sessions: [{ sessionId: 'idle', state: 'queued' }],
    connections: [{ sessionId: 'connected', serverName: 'local', state: 'connected', tools: ['read'], visibility: 'direct' }] })
  assert.equal(next.revision, 'config-rev')
  assert.equal(next.trusted, true)
  assert.deepEqual(JSON.parse(JSON.stringify(next.servers)), [{ name: 'local' }])
  assert.deepEqual(JSON.parse(JSON.stringify(next.inherited)), { path: 'parent.json' })
  assert.equal(next.statusRevision, 'status-2')
  assert.equal(next.sessions[0].sessionId, 'idle')
  assert.equal(next.connections[0].tools[0], 'read')
})

test('connection inventory reports direct, PTC-only and unknown visibility with bounded tool names', () => {
  const names = Array.from({ length: 14 }, (_, index) => `tool-${index}`)
  const details = ui.connectionToolDetails({ toolCount: 14, tools: names })
  assert.equal(details.toolCount, 14)
  assert.equal(details.tools.length, 12)
  assert.equal(details.more, 2)
  assert.equal(ui.visibilityKey('direct'), 'visibilityDirect')
  assert.equal(ui.visibilityKey('program'), 'visibilityProgram')
  assert.equal(ui.visibilityKey('unknown'), 'visibilityUnknown')
})

test('connection test results report failures, partial tool lists and cleanup warnings', () => {
  const summary = ui.probeSummary({ ok: false, stage: 'list', durationMs: 18.6, toolNames: ['lookup'], truncated: true, closeConfirmed: false }, (key, values) => `${key}:${values?.duration ?? ''}`)
  assert.equal(summary.label, 'probeFailed:19')
  assert.equal(summary.tools[0], 'lookup')
  assert.equal(summary.truncated, true)
  assert.equal(summary.cleanupWarning, true)
})

test('apply completion summary announces connected, queued and failed counts once', () => {
  const result = ui.applyOutcomeSummary([{ state: 'connected' }, { state: 'queued' }, { state: 'failed' }, { state: 'skipped' }],
    (key, values) => `${key}:${values.count}/${values.connected}/${values.queued}/${values.failed}/${values.other}`)
  assert.equal(result, 'applySummary:4/1/1/1/1')
  assert.match(client, /aria-live': 'polite'\s*\}, applyOutcomeSummary\(applyResults, t\)/)
})

test('disabled server configuration remains testable when trusted and the panel is idle', () => {
  const disabledServer = { name: 'local', config: { enabled: false, transport: 'stdio', command: 'node', args: ['--version'] } }
  assert.equal(ui.canProbeServer(disabledServer, { trusted: true, busy: false, pending: false }), true)
  assert.equal(ui.canProbeServer(disabledServer, { trusted: false, busy: false, pending: false }), false)
  assert.equal(ui.canProbeServer(disabledServer, { trusted: true, busy: true, pending: false }), false)
  assert.equal(ui.canProbeServer(disabledServer, { trusted: true, busy: false, pending: true }), false)
  assert.match(client, /disabled server rows retain a usable trusted connection test|Test connection/)
  assert.match(client, /probeDisabledHint/)
})

test('watch RPC keeps a 30 second client deadline and cancels with its owner', async () => {
  const delays = []
  let rpcArgs
  const context = { ...helperContext, setTimeout: (_callback, delay) => { delays.push(delay); return delays.length }, clearTimeout() {} }
  const { createApi } = runInNewContext(`${uiHelpers}\n({ createApi })`, context)
  const api = createApi({ rpc: { call: async (...args) => { rpcArgs = args; return { ok: true, value: { statusRevision: 's2' } } } } }, t)
  const owner = new AbortController()
  await api('watchConnections', { workspaceId: 'w', statusRevision: 's1' }, owner.signal, 30_000)
  assert.equal(delays[0], 30_000)
  assert.equal(rpcArgs[1], 'dsh-local-mcp/manage/watchConnections')
  assert.equal(rpcArgs[3].aborted, false)
  assert.match(client, /api\('watchConnections',[^\n]+30_000\)/)
  assert.match(client, /stopped = true; clearTimeout\(timer\); controller\?\.abort\(\)/)
})

test('apply controls stay independent of the server count after the last server is removed', () => {
  assert.equal(ui.canApplySessions(true, [{ sessionId: 'existing-session' }]), true)
  assert.match(client, /disabled: locked \|\| !canApplySessions\(snapshot\.trusted, sessions\)/)
  assert.match(client, /reconnectPayload\(sessionId, snapshot\.revision\)/)
})

test('UI metadata accurately describes trusted probing, session apply and live tool status', () => {
  const en = JSON.parse(readFileSync(new URL('../locale/en.json', import.meta.url), 'utf8'))
  const zh = JSON.parse(readFileSync(new URL('../locale/zh.json', import.meta.url), 'utf8'))
  assert.match(en.meta.description, /test trusted configurations/i)
  assert.match(en.meta.description, /active sessions/i)
  assert.match(zh.meta.description, /测试已信任的配置/)
  assert.match(zh.meta.description, /活动会话/)
})

test('panel styles use only the tokens available in the live theme catalog', () => {
  const css = client.slice(client.indexOf('const CSS = `'), client.indexOf('\n`;'))
  const used = [...css.matchAll(/--dsw-alias-[A-Za-z0-9-]+/g)].map(match => match[0])
  const supported = new Set([
    '--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2', '--dsw-alias-bg-overlay',
    '--dsw-alias-border-l1', '--dsw-alias-border-l2', '--dsw-alias-brand-primary', '--dsw-alias-label-primary',
    '--dsw-alias-label-secondary', '--dsw-alias-state-error-primary', '--dsw-alias-state-idle-primary',
    '--dsw-alias-state-success-primary', '--dsw-alias-state-warn-primary',
  ])
  assert.ok(used.length > 0)
  assert.deepEqual([...new Set(used)].filter(token => !supported.has(token)), [])
})
