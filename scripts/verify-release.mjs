import assert from 'node:assert/strict'
import { readFileSync, appendFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
assert.equal(process.env.GITHUB_REF_TYPE, 'tag', 'Publishing requires a Git version tag')
assert.equal(process.env.GITHUB_REF_NAME, `v${pkg.version}`, 'Git tag must exactly match package.json version')
assert.equal(pkg.repository.url, `git+https://github.com/${process.env.GITHUB_REPOSITORY}.git`, 'Publish repository must match npm provenance metadata')
const distTag = pkg.version.includes('-') ? 'next' : 'latest'
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `dist-tag=${distTag}\n`)
console.log(`Validated ${process.env.GITHUB_REF_NAME}; npm dist-tag: ${distTag}`)
