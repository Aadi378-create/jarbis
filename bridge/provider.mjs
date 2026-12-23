import { readFileSync,existsSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { query as toolQuery } from './groq.mjs'
const localOnly=process.env.JARVIS_LOCAL_ONLY==='1'
let local={}
try { local=JSON.parse(readFileSync(new URL('../workspace/local.json',import.meta.url),'utf8')) } catch {}
function geminiBackup(){
  if(localOnly||!process.env.LOCALAPPDATA)return {}
  const path=join(process.env.LOCALAPPDATA,'JarvisBedrock','gemini-key.dpapi')
  if(!existsSync(path))return {}
  try{
    const apiKey=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$s=(Get-Content -LiteralPath $env:JARVIS_GEMINI_KEY_FILE -Raw).Trim() | ConvertTo-SecureString; $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s);try{[Console]::Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($p))}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p);$s.Dispose()}"],{env:{...process.env,AWS_BEARER_TOKEN_BEDROCK:undefined,JARVIS_GEMINI_KEY_FILE:path},windowsHide:true,encoding:'utf8',timeout:10000,stdio:['ignore','pipe','pipe']}).trim()
    return apiKey?{apiKey,enabled:true,model:'gemini-3.5-flash-lite'}:{}
  }catch{console.error('[jarvis] Could not unlock Gemini backup key. Run Save Jarvis Gemini Key.');return {}}
}
const config = localOnly ? {forceLocal:true,local:{enabled:true,model:local.model||'qwen3:1.7b'}} : { apiKey:process.env.AWS_BEARER_TOKEN_BEDROCK?.trim(), region:process.env.AWS_REGION || 'us-east-1', bedrock:true,gemini:geminiBackup() }
// Never pass the model credential to desktop subprocesses or plugins.
delete process.env.AWS_BEARER_TOKEN_BEDROCK
export const PROVIDER = localOnly ? 'Local / offline text' : 'Bedrock'
export function query(input) { return toolQuery(input,{config}) }
