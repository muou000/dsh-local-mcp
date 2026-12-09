import assert from 'node:assert/strict'
import { readFileSync, globSync, statSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const candidates = [...globSync('artifacts/*.tgz', { cwd: root })]
const argument = process.argv[2] ?? (candidates.length === 1 ? join(root, candidates[0]) : undefined)
assert.ok(argument, 'Pass one package.tgz path, or keep exactly one tarball under artifacts/')
const bytes = gunzipSync(readFileSync(argument))
const files = new Map()
const string = buffer => buffer.toString('utf8').replace(/\0.*$/s, '')
let extended = {}
for (let offset = 0; offset + 512 <= bytes.length;) {
  const header = bytes.subarray(offset, offset + 512)
  if (header.every(value => value === 0)) break
  const size = parseInt(string(header.subarray(124, 136)).trim() || '0', 8)
  assert.ok(Number.isSafeInteger(size) && size >= 0, 'Invalid tar entry size')
  const content = bytes.subarray(offset + 512, offset + 512 + size)
  assert.equal(content.length, size, 'Truncated tar entry')
  const type = String.fromCharCode(header[156])
  const prefix = string(header.subarray(345, 500))
  let path = extended.path ?? `${prefix ? `${prefix}/` : ''}${string(header.subarray(0, 100))}`
  if (type === 'x') {
    extended = {}
    let cursor = 0
    while (cursor < content.length) {
      const space = content.indexOf(32, cursor)
      assert.ok(space > cursor, 'Invalid PAX record')
      const length = Number(content.subarray(cursor, space).toString())
      assert.ok(Number.isSafeInteger(length) && length > 0, 'Invalid PAX record length')
      const record = content.subarray(space + 1, cursor + length - 1).toString()
      const equals = record.indexOf('=')
      extended[record.slice(0, equals)] = record.slice(equals + 1)
      cursor += length
    }
  } else if (type === '5') {
    // npm tarballs may include explicit directory records.
  } else {
    assert.ok(type === '0' || type === '\0', `Unexpected tar entry type ${type}`)
    assert.ok(path.startsWith('package/') && !path.split('/').includes('..'), `Unsafe tar path ${path}`)
    path = path.slice('package/'.length)
    assert.ok(!files.has(path), `Duplicate tar path ${path}`)
    files.set(path, content)
    extended = {}
  }
  offset += 512 + Math.ceil(size / 512) * 512
}
const expected = new Set(['package.json'])
function include(path) {
  if (statSync(path).isDirectory()) for (const entry of readdirSync(path)) include(join(path, entry))
  else expected.add(relative(root, path).replaceAll('\\', '/'))
}
const source = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
for (const pattern of source.files) for (const file of globSync(pattern, { cwd: root })) include(join(root, file))
assert.deepEqual([...files.keys()].sort(), [...expected].sort(), 'Tarball must contain exactly the declared runtime resources')
const packed = JSON.parse(files.get('package.json').toString())
for (const field of ['name', 'version', 'license', 'exports', 'engines', 'dsh', 'repository', 'publishConfig']) assert.deepEqual(packed[field], source[field], `Packed ${field} differs from source`)
assert.notEqual(packed.private, true)
for (const [path, content] of files) {
  if (path !== 'package.json') assert.deepEqual(content, readFileSync(join(root, path)), `Tarball content differs: ${path}`)
}
console.log(`Tarball verified: ${packed.name}@${packed.version}; ${files.size} files; runtime modules, client, locales, example and license included.`)
