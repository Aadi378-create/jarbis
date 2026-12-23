import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export function resolveGeminiCli(packageRoot = fileURLToPath(new URL('../node_modules/@google/gemini-cli/', import.meta.url))) {
  try {
    const pkg = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'))
    const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.gemini
    if (bin) return join(packageRoot, bin)
  } catch {}
  // These paths also support incomplete installs with a missing manifest.
  for (const bin of ['bundle/gemini.js', 'dist/index.js']) {
    const candidate = join(packageRoot, bin)
    if (existsSync(candidate)) return candidate
  }
  return join(packageRoot, 'bundle/gemini.js')
}
export const CLI = resolveGeminiCli()

