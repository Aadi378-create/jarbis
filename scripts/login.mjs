import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { CLI } from './antigravity-cli.mjs'

if (CLI !== 'agy' && !existsSync(CLI)) {
  console.error('Antigravity CLI is not installed. Visit https://antigravity.google/docs/install?tab=cli')
  process.exit(1)
}
const env = { ...process.env }
for (const name of ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENAI_USE_VERTEXAI', 'GOOGLE_GENAI_USE_GCA']) delete env[name]
console.log('Choose Sign in with Google using your Google AI Pro account.')
console.log('Complete the Antigravity browser sign-in using your personal Google AI Pro account.')
console.log('After login, type /quit, then open Start-JARVIS.cmd.\n')
const child = spawn(CLI, [], { stdio: 'inherit', env, shell: false })
child.on('error', (error) => { console.error(error.message); process.exitCode = 1 })
child.on('exit', (code) => { process.exitCode = code ?? 1 })

