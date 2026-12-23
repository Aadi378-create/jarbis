import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveGeminiCli } from '../scripts/gemini-cli.mjs'

for (const bin of ['bundle/gemini.js', 'dist/index.js']) {
  test('Resolves Gemini package entry point: ' + bin, () => {
    const root = mkdtempSync(join(tmpdir(), 'jarvis-cli-'))
    try {
      writeFileSync(join(root, 'package.json'), JSON.stringify({ bin: { gemini: bin } }))
      assert.equal(resolveGeminiCli(root), join(root, bin))
    } finally { rmSync(root, { recursive: true, force: true }) }
  })
}
test('Finds an existing bundle when the package manifest is unavailable', () => {
  const root = mkdtempSync(join(tmpdir(), 'jarvis-cli-'))
  try {
    mkdirSync(join(root, 'bundle'))
    writeFileSync(join(root, 'bundle', 'gemini.js'), '')
    assert.equal(resolveGeminiCli(root), join(root, 'bundle', 'gemini.js'))
  } finally { rmSync(root, { recursive: true, force: true }) }
})

