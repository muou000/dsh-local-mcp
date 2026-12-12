import assert from 'node:assert/strict'
import { readFileSync, existsSync, globSync, statSync, readdirSync } from 'node:fs'
import { join, relative, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const read = file => readFileSync(join(root, file), 'utf8')
const pkg = JSON.parse(read('package.json'))
assert.equal(pkg.name, '@muou000/dsh-local-mcp')
assert.notEqual(pkg.private, true, 'The npm package must be publishable')
assert.match(pkg.version, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
assert.equal(pkg.license, 'MIT')
assert.equal(pkg.repository.url, 'git+https://github.com/muou000/dsh-local-mcp.git')
assert.equal(pkg.publishConfig.access, 'public')
assert.equal(pkg.publishConfig.registry, 'https://registry.npmjs.org')
assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
assert.equal(pkg.dsh.client.platform, 'web')
assert.equal(pkg.exports['./client'], './client.js')
const client = read('client.js')
assert.ok(client.includes(`id: '${pkg.name}'`), 'Client factory id must match the npm package')
assert.ok(read('cordis.patch.yml').includes(`name: '${pkg.name}'`), 'Bundle patch must mount this package')
assert.ok(read('LICENSE').includes('MIT License'))

const packaged = new Set(['package.json'])
function include(path) {
  const info = statSync(path)
  if (info.isDirectory()) for (const entry of readdirSync(path)) include(join(path, entry))
  else packaged.add(relative(root, path).replaceAll('\\', '/'))
}
for (const pattern of pkg.files) {
  const matches = [...globSync(pattern, { cwd: root })]
  assert.ok(matches.length, `No files match package.files entry ${pattern}`)
  for (const path of matches) include(join(root, path))
}
for (const [key, target] of Object.entries(pkg.exports)) {
  const matches = [...globSync(target, { cwd: root })]
  assert.ok(matches.length, `Export ${key} does not resolve`)
  for (const match of matches) assert.ok(packaged.has(match.replaceAll('\\', '/').replace(/^\.\//, '')), `Export ${key} is missing from package.files`)
}
for (const file of packaged) {
  assert.ok(!/(?:^|\/)(?:\.github|\.git|node_modules|test|artifacts)(?:\/|$)/.test(file), `Unexpected packaged path ${file}`)
  if (!file.endsWith('.js')) continue
  const source = read(file)
  for (const match of source.matchAll(/\bfrom\s+['"](?<path>\.[^'"]+)['"]/g)) {
    const dependency = relative(root, resolve(root, dirname(file), match.groups.path)).replaceAll('\\', '/')
    assert.ok(packaged.has(dependency), `${file} imports an unpackaged module: ${dependency}`)
  }
}
const { en, zh } = JSON.parse(client.match(/const dictionaries = (\{[\s\S]*?\n    \});/)[1])
assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
const placeholders = text => (text.match(/\{[^{}]+\}/g) ?? []).sort()
for (const key of Object.keys(en)) {
  assert.ok(en[key].trim() && zh[key].trim(), `Empty translation: ${key}`)
  assert.deepEqual(placeholders(en[key]), placeholders(zh[key]), `Mismatched placeholders: ${key}`)
}
for (const [, key] of client.matchAll(/\bt\('([^']+)'/g)) assert.ok(Object.hasOwn(en, key), `Missing translation: ${key}`)
for (const lang of ['en', 'zh']) {
  const { meta } = JSON.parse(read(`locale/${lang}.json`))
  assert.ok(meta.title && meta.description)
}
const svg = read(pkg.exports['./icon'].replace(/^\.\//, ''))
assert.match(svg, /<svg\b/)
assert.ok(!/<(?:script|foreignObject|image|style)\b/i.test(svg), 'Plugin icon must be self-contained')

const syntaxFiles = new Set([...packaged].filter(file => file.endsWith('.js')))
for (const pattern of ['scripts/*.mjs', 'test/**/*.js', 'test/**/*.mjs']) for (const file of globSync(pattern, { cwd: root })) syntaxFiles.add(file)
for (const file of syntaxFiles) {
  assert.ok(existsSync(join(root, file)), file)
  const result = spawnSync(process.execPath, ['--check', join(root, file)], { stdio: 'inherit' })
  if (result.error) throw result.error
  assert.equal(result.status, 0, `Syntax check failed: ${file}`)
}
console.log(`Package checks passed: ${pkg.name}@${pkg.version}, ${packaged.size} shipped files, ${Object.keys(zh).length} translated UI keys.`)
