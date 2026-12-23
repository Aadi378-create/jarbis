import { spawn } from 'node:child_process'
import { existsSync, readdirSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { createInterface } from 'node:readline'

export function codexEnvironment(source = process.env) {
  const env = { ...source }
  for (const key of Object.keys(env)) if (/^(OPENAI_API_KEY|CODEX_API_KEY|OPENAI_BASE_URL|OPENAI_ORG_ID|OPENAI_PROJECT_ID)$/i.test(key)) delete env[key]
  return env
}
export function findCodex() {
  const bases = [...new Set([process.env.LOCALAPPDATA, join(homedir(), 'AppData', 'Local')].filter(Boolean))]
  for (const local of bases) {
  const base=join(local,'OpenAI','Codex','bin')
  if (existsSync(base)) for (const name of readdirSync(base).reverse()) {
    const path = join(base, name, 'codex.exe')
    if (existsSync(path)) return path
  }
  }
  for (const dir of (process.env.PATH || '').split(';')) {
    const path = join(dir, 'codex.exe'); if (existsSync(path)) return path
  }
  throw new Error('Codex CLI was not found. Install the official Codex Windows app and sign in with ChatGPT.')
}
export function codingRoute(raw) {
  if (raw.startsWith('[JARVIS_CODEX]\n')) return { text: raw.slice(15), codex: true }
  const question=/^\s*(?:how|why|what|explain|tell me about)\b/i.test(raw)
  const coding=/\b(?:write|create|make|develop|build|debug|fix|refactor|implement|test)\b[\s\S]{0,160}\b(?:code|program|script|website|app|project|function|bug|tests?|replica|clone|swiggy)\b/i.test(raw)
  const remake=/^\s*(?:(?:please|jarvis)[, ]+)?(?:clone|remake|recreate)\s+\S/i.test(raw)
  return { text: raw, codex: !question&&(coding||remake)&&!/\b(?:logisim|circuit)\b/i.test(raw) }
}
export function codingInstructions(task) {
  return 'You are the coding worker for JARVIS. Complete the requested task inside the current projects folder, using a named project subfolder. Create working files rather than just describing a plan. Inspect existing files before overwriting. Never read credentials. Run relevant build/tests and report actual results, filenames and limitations. For app or website replicas: use supplied screenshots as references; if none are supplied, implement a useful visual approximation and say that exact matching is unverified. Build functional navigation and relevant interactions, not a static screenshot. For a food-delivery app include restaurant browsing, search/filter, menu, cart quantities, totals and a demo checkout. Use sample data until real services are provided. Clearly identify demo payments/orders. Prefer a self-contained HTML/CSS/JS app when dependency installation is unavailable. Include a README with exact run commands. For self-contained static apps, use relative asset paths and report the managed JARVIS URL http://127.0.0.1:8792/<project-folder>/ (available while JARVIS is running). Do not start a separate temporary server for those apps. For backend apps, start only necessary localhost services and document their lifecycle. On Windows use npm.cmd and npx.cmd. Save text as UTF-8; prefer HTML entities and JavaScript Unicode escapes for symbols if shell encoding is uncertain. Never claim the preview opened or tests passed without evidence. Do not claim native APK installation, production backend, GUI actions or Logisim simulation without verification.\n\nUser task:\n'+task
}
export function codexArgs(cwd, fullAccess) {
  return ['exec', '--json', '--ephemeral', '--ignore-user-config', '--skip-git-repo-check', '-C', cwd,
    '-c', 'forced_login_method="chatgpt"', '-c', 'model_provider="openai"', '-c', 'approval_policy="never"',
    '-c', 'model_reasoning_effort="medium"',
    '--sandbox', fullAccess ? 'danger-full-access' : 'workspace-write', '-']
}
export async function runCodex({task, cwd, fullAccess = false, signal, onText = () => {}, onProgress=()=>{}, launch = spawn, executable}) {
  const cli = executable || findCodex(), env = codexEnvironment()
  // Check the CLI's public status, never read or copy its credential files.
  const status = await new Promise((resolve, reject) => {
    const child = launch(cli, ['login', 'status'], {env, windowsHide:true, stdio:['ignore','pipe','pipe'], signal})
    let output = ''; const timer=setTimeout(()=>child.kill(),15000)
    for (const stream of [child.stdout,child.stderr]) stream.on('data', chunk => { output=(output+chunk).slice(-12000) })
    child.on('error', reject); child.on('close', code => {clearTimeout(timer);resolve(code===0 && /Logged in using ChatGPT/i.test(output))})
  })
  if (!status) throw new Error('Codex needs a ChatGPT login. Run Login-Codex.cmd in the JARVIS folder. API-key billing is disabled for this integration.')
  const projectRoot=join(cwd,'projects'); mkdirSync(projectRoot,{recursive:true})
  return new Promise((resolve,reject)=>{
    let answer='', failure='', settled=false, accessDenied=false
    const child=launch(cli,codexArgs(projectRoot,fullAccess),{cwd:projectRoot,env,windowsHide:true,stdio:['pipe','pipe','pipe'],signal})
    const timer=setTimeout(()=>{failure='Codex reached the ten-minute task limit.';child.kill()},600000)
    const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(answer)}
    const lines=createInterface({input:child.stdout})
    lines.on('line',line=>{
      let event;try{event=JSON.parse(line)}catch{return}
      if(event.type==='thread.started')onProgress('Connected')
      if(event.type==='item.started'&&event.item?.type==='command_execution')onProgress('Running project command')
      if(event.type==='item.completed'&&event.item?.type==='file_change')onProgress('Saved project files')
      if(event.type==='turn.completed')failure=''
      if(event.type==='item.completed' && event.item?.type==='agent_message') {const text=event.item.text||'';answer+=(answer?'\n\n':'')+text;onText((answer===text?'':'\n\n')+text)}
      if(event.type==='turn.failed')failure=event.error?.message||'Codex task failed.'
      if(event.type==='error')failure=event.message||'Codex reported an error.'
    })
    child.stderr.on('data',chunk=>{if(/access is denied|permission denied/i.test(String(chunk)))accessDenied=true}) // Classify without forwarding account diagnostics.
    child.stdin.on('error',()=>{})
    child.on('error',error=>finish(error))
    child.on('close',code=>finish(failure||code!==0||!answer?new Error(failure||(accessDenied?'Windows denied Codex access to its local state. Run JARVIS from your normal Windows desktop account and check that Codex can start there.':'Codex ended without a completed answer. Check your ChatGPT usage limit and login.')):null))
    child.stdin.end(codingInstructions(task))
  })
}
