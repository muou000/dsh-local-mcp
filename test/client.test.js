import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

// The DSH browser entry is a single classic script. Test just its pure form
// helpers without mounting a UI or depending on React or a Host.
const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const helpers = client.slice(client.indexOf('function serverDraft('), client.indexOf('function Editor('))
const { serverDraft, draftChanged, buildServer } = runInNewContext(`${helpers}\n({ serverDraft, draftChanged, buildServer })`, { URL })
const t = key => key
const row = { name: 'local', config: { transport: 'stdio', command: 'node', args: ['one'] } }

test('refresh can reuse a draft only when its server and ownership are unchanged', () => {
  const draft = serverDraft(row, 'v1')
  draft.command = 'other'
  const fresh = { servers: [structuredClone(row)], revision: 'v2' }
  assert.equal(draftChanged(draft, fresh), false)
  assert.equal(buildServer(draft, fresh, false, t).config.command, 'other')
  assert.equal(row.config.command, 'node')
  for (const servers of [[], [{ ...row, inherited: true }], [{ ...row, config: { ...row.config, command: 'changed' } }]]) {
    assert.equal(draftChanged(draft, { ...fresh, servers }), true)
  }
  assert.equal(draftChanged(serverDraft(null, 'v1'), fresh), false)
})

test('editing a disabled HTTP placeholder preserves its URL and headers', () => {
  const config = { enabled: false, url: 'https://example.test', headers: { Accept: 'application/json' } }
  const draft = serverDraft({ name: 'remote', config }, 'v1')
  const saved = buildServer(draft, { servers: [] }, false, t)
  assert.equal(saved.config.transport, 'streamable-http')
  assert.equal(saved.config.url, config.url)
  assert.equal(saved.config.headers.Accept, config.headers.Accept)
  assert.equal(saved.config.enabled, false)
})

test('editor refuses invalid maps, ambiguous URLs and plugin-owned names', () => {
  const draft = serverDraft(row, 1)
  const snapshot = { servers: [row], registered: [{ name: 'plugin' }] }
  for (const [change, error] of [
    [{ name: 'plugin' }, /duplicateName/],
    [{ env: '[1]' }, /invalidMap/],
    [{ transport: 'streamable-http', url: 'https://example.test', headers: '{"x":42}' }, /invalidMap/],
    [{ transport: 'streamable-http', url: 'https:example.test' }, /requiredUrl/],
  ]) assert.throws(() => buildServer({ ...draft, ...change }, snapshot, true, t), error)
})
