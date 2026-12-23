// Standalone Edge application window with a local background service.
// This is a web-backed desktop wrapper, not an Electron/native installer.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync, openSync, cpSync, rmSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startLocal } from './local-ai.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
process.chdir(root)
const data = join(root, 'workspace')
mkdirSync(data, { recursive: true })
const statePath = join(data, 'desktop-control.json')
const log = openSync(join(data, 'desktop.log'), 'a')
const children = []
let control, stopping = false
function popup(message) {
  console.error('JARVIS_ERROR: ' + message)
  if (process.env.JARVIS_DESKTOP_HOST === 'native') return
  // Fixed PowerShell program; the message is passed as data, never shell text.
  const script = "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show($env:JARVIS_NOTICE,'JARVIS') | Out-Null"
  spawn('powershell.exe', ['-NoProfile', '-Command', script], {
    windowsHide: true, env: { ...process.env, JARVIS_NOTICE: message }, stdio: 'ignore',
  }).unref()
}
function appWindow() {
  console.log('JARVIS_READY')
  const browsers = [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ]
  const browser = browsers.find(existsSync)
  if (!browser) throw new Error('Install Microsoft Edge or Google Chrome.')
  spawn(browser, ['--app=http://127.0.0.1:5173/', '--new-window'], {
    detached: true, windowsHide: false, stdio: 'ignore',
  }).unref()
}
async function previous(action) {
  try {
    const state = JSON.parse(readFileSync(statePath, 'utf8'))
    if (state.port !== 8791 || !/^[a-f0-9]{64}$/.test(state.token)) return false
    const response = await fetch('http://127.0.0.1:8791/' + state.token + '/' + action, {
      method: 'POST', signal: AbortSignal.timeout(1500),
    })
    return response.ok
  } catch { return false }
}
function run(path, args = []) {
  const child = spawn(process.execPath, [path, ...args], {
    cwd: root, windowsHide: true, stdio: ['ignore', log, log], env: process.env,
  })
  children.push(child)
  child.on('error', (error) => { popup(error.message); shutdown() })
  return child
}
function shutdown() {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill()
  control?.close()
  rmSync(statePath, { force: true })
  setTimeout(() => process.exit(0), 200).unref()
}
async function buildIfNeeded() {
  if (existsSync(join(root, 'dist', 'index.html'))) return
  for (const [path, args] of [
    ['node_modules/typescript/bin/tsc', ['-b']],
    ['node_modules/vite/bin/vite.js', ['build']],
  ]) {
    if (!existsSync(join(root, path))) throw new Error('Install dependencies with Install-JARVIS.cmd first.')
    const child = run(path, args)
    await new Promise((resolve, reject) => child.once('exit', (code) => code === 0 ? resolve() : reject(new Error('Build failed. See workspace/desktop.log.'))))
  }
}
async function main() {
  if (process.argv.includes('--stop')) {
    if (!(await previous('stop'))) popup('JARVIS background service is not running.')
    return
  }
  if (await previous('open')) return
  const token = randomBytes(32).toString('hex')
  control = createServer((req, res) => {
    if (req.headers.origin || req.method !== 'POST' || req.headers.host !== '127.0.0.1:8791') {
      res.writeHead(403).end(); return
    }
    if (req.url === '/' + token + '/open') {
      appWindow(); res.writeHead(200).end('ok')
    } else if (req.url === '/' + token + '/stop') {
      res.writeHead(200).end('ok'); shutdown()
    } else res.writeHead(404).end()
  })
  await new Promise((resolve, reject) => {
    control.once('error', reject)
    control.listen(8791, '127.0.0.1', resolve)
  })
  writeFileSync(statePath, JSON.stringify({ port: 8791, token }))
  // Optional exact HTTPS origin from the phone setup. Nothing is LAN-bound.
  const phoneConfig = join(root, 'phone-origin.txt')
  if (existsSync(phoneConfig)) {
    const origin = readFileSync(phoneConfig, 'utf8').trim()
    const url = new URL(origin)
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.ts.net') || url.origin !== origin) {
      throw new Error('phone-origin.txt must contain the exact HTTPS Tailscale origin, without a trailing slash.')
    }
    process.env.JARVIS_PUBLIC_ORIGIN = origin
    process.env.JARVIS_ALLOWED_ORIGINS = [process.env.JARVIS_ALLOWED_ORIGINS, origin].filter(Boolean).join(',')
  }
  await buildIfNeeded()
  try {
    const access=JSON.parse(readFileSync(join(data,'groq.json'),'utf8'))
    if(access.fullAccess===true)process.env.JARVIS_ALLOW_WRITES='1'
  }catch{}
  if(existsSync(join(data,'local.json'))) {
    const local=await startLocal();if(local)children.push(local)
  }
  const wasm = join(root, 'node_modules/@mediapipe/tasks-vision/wasm')
  if (existsSync(wasm) && !existsSync(join(root, 'public/mediapipe/vision_wasm_internal.wasm'))) {
    cpSync(wasm, join(root, 'public/mediapipe'), { recursive: true })
  }
  const bridge = run('bridge/server.mjs')
  run('scripts/preview.mjs')
  const face = run('node_modules/vite/bin/vite.js', ['preview', '--host', '127.0.0.1', '--port', '5173', '--strictPort'])
  for (const child of [bridge, face]) child.once('exit', (code) => {
    if (!stopping) { popup('JARVIS stopped (exit ' + code + '). Close any old CMD server, then try again. Details: workspace/desktop.log'); shutdown() }
  })
  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      const results = await Promise.all([
        fetch('http://127.0.0.1:5173/', { signal: AbortSignal.timeout(1000) }),
        fetch('http://127.0.0.1:8787/health', { signal: AbortSignal.timeout(1000) }),
      ])
      if (results.every((response) => response.ok)) { appWindow(); return }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('JARVIS startup timed out. See workspace/desktop.log.')
}
main().catch((error) => { popup(error.message); shutdown() })
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

