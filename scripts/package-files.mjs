import assert from 'node:assert/strict'
import { globSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = dirname(dirname(fileURLToPath(import.meta.url)))
export const read = file => readFileSync(join(root, file), 'utf8')
export const pkg = JSON.parse(read('package.json'))
export const packaged = new Set(['package.json'])

function include(path) {
  if (statSync(path).isDirectory()) {
    for (const entry of readdirSync(path)) include(join(path, entry))
    return
  }
  const file = relative(root, path).replaceAll('\\', '/')
  assert.ok(!/(?:^|\/)(?:\.github|\.git|\.dsh|\.codegraph|node_modules|test|artifacts)(?:\/|$)/.test(file), `Unexpected packaged path ${file}`)
  packaged.add(file)
}

for (const pattern of pkg.files) {
  const matches = [...globSync(pattern, { cwd: root })]
  assert.ok(matches.length, `No files match package.files entry ${pattern}`)
  for (const path of matches) include(join(root, path))
}
