import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { query as agyQuery } from './antigravity.mjs'
import { query as groqQuery } from './groq.mjs'

const data = join(process.cwd(), 'workspace')
function backupConfig(name) {
  let config={}
  try {config=JSON.parse(readFileSync(join(data,name+'.json'),'utf8'))}catch{}
  let apiKey=name==='gemini'?process.env.GEMINI_API_KEY||'':''
  const path=join(data,name+'-key.dat')
  if(!apiKey&&existsSync(path)) {
    try {apiKey=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','Add-Type -AssemblyName System.Security; [Console]::Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($env:JARVIS_KEY_FILE),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))'],{env:{...process.env,JARVIS_KEY_FILE:path},windowsHide:true,encoding:'utf8',timeout:10000,stdio:['ignore','pipe','pipe']}).trim()}catch{console.error('[jarvis] Could not unlock '+name+' backup key.')}
  }
  return {...config,apiKey,...(name==='gemini'&&apiKey?{enabled:config.enabled!==false}:{})}
}
export const groqConfig = (() => {
  let config = {}
  try { config = JSON.parse(readFileSync(join(data, 'groq.json'), 'utf8')) } catch {}
  let apiKey = process.env.GROQ_API_KEY || ''
  const keyPath = join(data, 'groq-key.dat')
  if (!apiKey && existsSync(keyPath)) {
    try {
      apiKey = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        'Add-Type -AssemblyName System.Security; [Console]::Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($env:JARVIS_KEY_FILE),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))'],
      { env: { ...process.env, JARVIS_KEY_FILE: keyPath }, windowsHide: true, encoding: 'utf8', timeout: 10000, stdio: ['ignore','pipe','pipe'] }).trim()
    } catch { console.error('[jarvis] Could not unlock Groq key. Run Groq-Setup.exe again.') }
  }
  return { ...config, apiKey, gemini:backupConfig('gemini'),local:backupConfig('local') }
})()
export const PROVIDER = process.env.JARVIS_PROVIDER || (groqConfig.apiKey || groqConfig.enabled || groqConfig.gemini.apiKey || groqConfig.local.enabled ? 'groq' : 'antigravity')
export function query(input) { return PROVIDER === 'groq' ? groqQuery(input, { config: groqConfig }) : agyQuery(input) }
