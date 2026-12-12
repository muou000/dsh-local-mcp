import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseDocument } from 'yaml'

for (const file of ['.github/workflows/ci.yml', '.github/workflows/publish.yml']) {
  const document = parseDocument(readFileSync(file, 'utf8'), { uniqueKeys: true })
  if (document.errors.length) throw new AggregateError(document.errors, `Invalid GitHub Actions YAML: ${file}`)
  const workflow = document.toJS()
  if (!workflow || typeof workflow !== 'object' || !workflow.jobs || typeof workflow.jobs !== 'object') throw new Error(`${file}: expected a workflow with jobs`)
  if (file.endsWith('/ci.yml')) {
    if (!workflow.on || !workflow.jobs.check) throw new Error(`${file}: missing CI triggers or check job`)
    const matrix = workflow.jobs.check.strategy?.matrix?.os
    if (!Array.isArray(matrix) || !matrix.includes('ubuntu-latest') || !matrix.includes('windows-latest')) {
      throw new Error(`${file}: CI must test both Ubuntu and Windows`)
    }
  } else {
    assert.deepEqual(workflow.on, { push: { tags: ['v*'] } }, `${file}: publishing must only trigger on version tags`)
    assert.equal(workflow.jobs.verify?.uses, './.github/workflows/ci.yml')
    const publish = workflow.jobs.publish
    assert.equal(publish?.needs, 'verify', `${file}: publish must depend on CI`)
    if (publish.permissions?.['id-token'] !== 'write') throw new Error(`${file}: OIDC permission is missing`)
    const commands = publish.steps.map(step => step.run).filter(Boolean)
    const releases = commands.filter(command => command.includes('npm publish'))
    assert.equal(releases.length, 1, `${file}: expected a single trusted publishing step`)
    assert.equal(commands.at(-1), releases[0])
    for (const check of ['node scripts/verify-release.mjs', 'node scripts/check-tarball.mjs']) assert.ok(commands.includes(check))
    for (const flag of ['npm publish ./artifacts/*.tgz', '--provenance', '--ignore-scripts', 'steps.release.outputs.dist-tag']) {
      assert.ok(releases[0].includes(flag), `${file}: missing ${flag}`)
    }
    assert.doesNotMatch(JSON.stringify(workflow), /NODE_AUTH_TOKEN|NPM_TOKEN/)
  }
  console.log(`Workflow YAML validated: ${file}`)
}
