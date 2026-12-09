import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

/** Shell tool metadata is not necessarily present in the Host's own environment. */
export function installedRequire() {
  const candidates = []
  if (process.env.DSH_INSTALL_DIR) candidates.push(join(process.env.DSH_INSTALL_DIR, 'package.json'))
  // Desktop ships the same CLI package inside its ASAR. Never unpack or modify it.
  for (const resources of [process.resourcesPath, join(dirname(process.execPath), 'resources')]) {
    if (resources) candidates.push(join(resources, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh', 'package.json'))
  }
  // npm/source launches identify the CLI through their entrypoint, not plugin cwd.
  if (process.argv[1]) {
    let directory = dirname(resolve(process.argv[1]))
    for (let depth = 0; depth < 8; depth++) {
      candidates.push(join(directory, 'package.json'))
      const parent = dirname(directory)
      if (parent === directory) break
      directory = parent
    }
  }
  for (const candidate of new Set(candidates)) {
    try {
      const manifest = JSON.parse(readFileSync(candidate, 'utf8'))
      if (manifest.name !== '@deepseek-ai/dsh') continue
      return createRequire(candidate)
    } catch { /* Try the next bounded installation candidate. */ }
  }
  throw new Error('Project MCP could not locate the running DSH installation. Use a supported Desktop or CLI installation.')
}
