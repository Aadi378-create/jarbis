import { existsSync } from 'node:fs'
import { CLI } from './antigravity-cli.mjs'
console.log('\nJARVIS - Gemini through Antigravity')
console.log('Node.js: ' + process.versions.node)
console.log('Antigravity CLI: ' + (CLI === 'agy' ? 'looking for agy on PATH' : existsSync(CLI) ? CLI : 'not installed'))
console.log('Authentication: run agy once and sign in with your personal Google AI Pro account.')
console.log('JARVIS reuses that Antigravity sign-in. Gemini CLI login is a separate, unsupported consumer path.')
console.log('If needed, install Antigravity CLI: https://antigravity.google/docs/install?tab=cli')
console.log('Voice: browser speech; ElevenLabs is optional.')
console.log('Start on Windows: npm.cmd start')
console.log('Open http://127.0.0.1:5173 in Chrome or Edge, click INITIALISE and allow the microphone.\n')

