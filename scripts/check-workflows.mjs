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
    if (!workflow.on?.push?.tags?.includes('v*')) throw new Error(`${file}: publishing must only trigger on version tags`)
    const publish = workflow.jobs.publish
    if (!publish?.needs?.includes('verify')) throw new Error(`${file}: publish must depend on CI`)
    if (publish.permissions?.['id-token'] !== 'write') throw new Error(`${file}: OIDC permission is missing`)
    const script = publish.steps.map(step => step.run ?? '').join('\n')
    if (!script.includes('npm publish artifacts/*.tgz') || !script.includes('--provenance') || !script.includes('--ignore-scripts')) {
      throw new Error(`${file}: must publish the tested tarball with provenance and scripts disabled`)
    }
  }
  console.log(`Workflow YAML validated: ${file}`)
}
