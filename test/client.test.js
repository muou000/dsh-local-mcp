import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

// Exercise form helpers and handlers from the classic script without React or a Host.
const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const helpers = client.slice(client.indexOf('function serverDraft('), client.indexOf('function Editor('))
const { serverDraft, draftChanged, buildServer } = runInNewContext(`${helpers}\n({ serverDraft, draftChanged, buildServer })`, { URL })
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
