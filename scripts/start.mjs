/**
 * One command to run JARVIS: the bridge (brain) and the Vite dev server (face)
 * together, so a student types `npm start` and nothing else.
 *
 * Two long-running processes normally mean two terminals. This launcher spawns
 * both as children, tags their output so you can tell them apart, and shuts
 * them down together on Ctrl-C — no extra dependency, just Node.
 *
 * Pass --writes to allow JARVIS to take real actions (drive the phone, the
 * browser, send things): `npm start -- --writes`.
 */

import { spawn } from 'node:child_process'
import process from 'node:process'
import {startLocal} from './local-ai.mjs'
import { cpSync, existsSync, mkdirSync, watchFile, unwatchFile } from 'node:fs'

/**
 * Put MediaPipe's WebAssembly where the page can actually load it.
 *
 * Hand tracking needs a WASM runtime, and the usual recipe fetches it from a
 * CDN. That fails here twice over. The page's CSP names no CDN in `script-src`,
 * and the runtime arrives as a script — so it is blocked, and the failure
 * surfaces as gesture control simply never starting. And a CDN import is a live
 * supply-chain dependency: executable code, re-resolved on every load, that we
 * do not control and cannot pin against being changed under us.
 *
 * Copying it out of node_modules solves both. It is served from our own origin,
 * so `'self'` covers it; and it is the exact bytes of the version in the
 * lockfile. It stays out of git — 34 MB of build output does not belong in a
 * repository — and is re-copied whenever it is missing, which costs nothing
 * after the first run.
 */
function vendorWasm() {
  const from = 'node_modules/@mediapipe/tasks-vision/wasm'
  const to = 'public/mediapipe'
  if (!existsSync(from)) return // gesture control is optional; carry on without it
  if (existsSync(`${to}/vision_wasm_internal.wasm`)) return
  try {
    mkdirSync(to, { recursive: true })
    cpSync(from, to, { recursive: true })
    console.log('  vendored the hand-tracking runtime into public/mediapipe.')
  } catch (err) {
    console.warn(`  could not vendor the hand-tracking runtime: ${err.message}`)
  }
}

const writes = process.argv.includes('--writes')
const production = process.argv.includes('--production')
const appWindow = process.argv.includes('--app')
const localOnly=process.env.JARVIS_LOCAL_ONLY==='1'
if(localOnly){
  for(const name of ['AWS_BEARER_TOKEN_BEDROCK','JARVIS_PHONE_TOKEN','JARVIS_TAILSCALE_LOGIN','JARVIS_PUBLIC_ORIGIN','JARVIS_ALLOW_WRITES','JARVIS_ALLOWED_ORIGINS'])delete process.env[name]
  process.env.JARVIS_BRIDGE_HOST='127.0.0.1'
  process.env.JARVIS_BRIDGE_PORT='8798'
  if(writes)throw new Error('Local text mode cannot enable device writes.')
}

// A dim label per process, so the interleaved logs stay readable.
const paint = (tag, colour) => (line) =>
  line
    .toString()
    .split('\n')
    .filter((l) => l.length)
    .map((l) => `\x1b[${colour}m${tag}\x1b[0m ${l}`)
    .join('\n')

const children = new Set()
const plannedBridgeRestarts = new WeakSet()
const reloadSignal = '.jarvis-bridge-reload'
let bridgeChild

function run(name, command, args, colour, env) {
  const label = paint(name, colour)
  const child = spawn(command, args, {
    env: { ...process.env, ...env, ...(name==='face'?{AWS_BEARER_TOKEN_BEDROCK:undefined,JARVIS_PHONE_TOKEN:undefined}:{}) },
    shell: false,
  })
  child.stdout.on('data', (d) => process.stdout.write(label(d) + '\n'))
  child.stderr.on('data', (d) => process.stderr.write(label(d) + '\n'))
  child.on('error', err => {
    children.delete(child)
    console.error(label('Unable to start: ' + err.code))
    shutdown(1)
  })
  child.on('exit', (code) => {
    children.delete(child)
    if (stopping) return
    if (name === 'bridge' && plannedBridgeRestarts.has(child)) {
      bridgeChild = run('bridge', process.execPath, ['bridge/server.mjs'], '36', bridgeEnv)
      return
    }
    // If either half dies the other is useless, so take the whole thing down
    // rather than leave a half-running app that looks alive but cannot answer.
    console.log(`\x1b[${colour}m${name}\x1b[0m exited (${code}); stopping the rest.`)
    shutdown(code || 1)
  })
  children.add(child)
  return child
}

let stopping = false
function shutdown(code) {
  if (stopping) return
  stopping = true
  unwatchFile(reloadSignal)
  for (const c of children) {
    try {
      c.kill('SIGTERM')
    } catch {
      /* already gone */
    }
  }
  setTimeout(() => process.exit(code), 300)
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

/**
 * Tell the bridge which port the face will actually be on.
 *
 * The bridge only trusts WebSocket origins on localhost:5173-5199 and
 * 4173-4199, which is the right default — a socket that any local page can open
 * is a socket that drives every MCP server on the machine. But a launcher that
 * assigns a port outside that range produces the single most confusing failure
 * this project has: the interface loads, the reactor spins, the microphone
 * hears you, and the brain answers nothing, because the handshake is being 403'd
 * somewhere neither half reports. Passing the port through closes that gap
 * without widening what the bridge trusts by default.
 */
const port = production ? (localOnly?'5180':'5173') : process.env.PORT
const bridgeEnv = writes ? { JARVIS_ALLOW_WRITES: '1' } : {}
if (port) {
  bridgeEnv.JARVIS_ALLOWED_ORIGINS = `http://localhost:${port},http://127.0.0.1:${port}`
  console.log(`  serving the face on port ${port}; the bridge will accept it.\n`)
}

if (process.env.JARVIS_PUBLIC_ORIGIN) {
  bridgeEnv.JARVIS_ALLOWED_ORIGINS = [bridgeEnv.JARVIS_ALLOWED_ORIGINS, process.env.JARVIS_ALLOWED_ORIGINS, process.env.JARVIS_PUBLIC_ORIGIN].filter(Boolean).join(',')
}
if(localOnly){
  const child=await startLocal();if(child)children.add(child)
  let ready=false
  for(let i=0;i<40;i++){
    if(await fetch('http://127.0.0.1:11434/api/tags',{signal:AbortSignal.timeout(1000)}).then(r=>r.ok).catch(()=>false)){ready=true;break}
    await new Promise(resolve=>setTimeout(resolve,500))
  }
  if(!ready){console.error('Local inference is unavailable; run Local-AI-Setup.cmd.');shutdown(1);throw new Error('Local inference unavailable')}
}
vendorWasm()

console.log('\nJ.A.R.V.I.S. starting — the brain and the face.\n')
bridgeChild = run('bridge', process.execPath, ['bridge/server.mjs'], '36', bridgeEnv)
if (production) {
  // Local maintenance only: touching this marker reloads the assistant backend.
  // Never exposed by the page or API; the original launcher retains its key.
  watchFile(reloadSignal, { interval: 900, persistent: false }, (now, before) => {
    if (!now.mtimeMs || now.mtimeMs === before.mtimeMs || stopping || !bridgeChild || plannedBridgeRestarts.has(bridgeChild)) return
    plannedBridgeRestarts.add(bridgeChild)
    if (!bridgeChild.kill('SIGTERM')) plannedBridgeRestarts.delete(bridgeChild)
  })
}
// npm is a shell script on most systems; call the vite binary directly so we do
// not need shell:true (which would break the argument handling above).
run('face', process.execPath, production ? ['node_modules/vite/bin/vite.js', 'preview', '--port', port, '--strictPort'] : ['node_modules/vite/bin/vite.js'], '35', {})

console.log(
  '\nWhen it says the dev server is ready, open the URL it prints in Chrome,\n' +
    'click INITIALISE, and say "Hey Jarvis". Ctrl-C stops everything.\n',
)

if (appWindow) void (async()=>{
  const origin='http://127.0.0.1:'+port;
  for(let i=0;i<40&&!stopping;i++){
    if(await fetch(origin+'/bridge/health',{signal:AbortSignal.timeout(600)}).then(async r=>r.ok && (await r.json()).service==='jarvis').catch(()=>false)){
      const browser=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
      if(browser){
        const env={...process.env};delete env.AWS_BEARER_TOKEN_BEDROCK;delete env.JARVIS_PHONE_TOKEN;
        const desktop = spawn(browser,['--app='+origin+'/'+(localOnly?'?local=1':''),'--new-window'],{env,windowsHide:false,detached:true,stdio:'ignore'});
        desktop.on('error', () => shutdown(22));
        desktop.unref();
      } else shutdown(22);
      return;
    }
    await new Promise(r=>setTimeout(r,350));
  }
  if (!stopping) shutdown(21);
})();
