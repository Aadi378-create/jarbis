import {existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {findCodex,codexEnvironment} from '../bridge/codex.mjs'
const root=fileURLToPath(new URL('../',import.meta.url)),data=join(root,'workspace')
const config=name=>{try{return JSON.parse(readFileSync(join(data,name+'.json'),'utf8'))}catch{return {}}}
async function check(url){try{const r=await fetch(url,{signal:AbortSignal.timeout(3000)});return r.ok?await r.json():null}catch{return null}}
const report={time:new Date().toISOString(),node:process.version,checks:{}}
function line(name,value){report.checks[name]=value;console.log(name+': '+value)}
line('Groq key',existsSync(join(data,'groq-key.dat'))||Boolean(process.env.GROQ_API_KEY)?'configured (not sent or decrypted by Doctor)':'missing - use Groq-Setup.exe')
line('Gemini backup',existsSync(join(data,'gemini-key.dat'))||Boolean(process.env.GEMINI_API_KEY)?'key configured; check Free tier in Google AI Studio':'not configured - use Gemini-Setup.exe')
line('PC access',config('groq').fullAccess?'full access saved; restart after settings changes':'approval mode')
line('Desktop app',await check('http://127.0.0.1:8787/health')?'bridge reachable':'bridge not reachable - restart JARVIS')
line('Project previews',await check('http://127.0.0.1:8792/health')?'managed preview service ready':'not running - restart JARVIS, or check whether port 8792 is occupied')
try{const status=spawnSync(findCodex(),['login','status'],{env:codexEnvironment(),windowsHide:true,encoding:'utf8',timeout:15000,stdio:['ignore','pipe','pipe']});line('Codex',status.status===0&&/Logged in using ChatGPT/i.test(String(status.stdout)+String(status.stderr))?'ChatGPT subscription login ready':'check ChatGPT login with Login-Codex.cmd')}
catch(error){const text=String(error.stderr||'');line('Codex',/Logged in using ChatGPT/i.test(text)?'ChatGPT subscription login ready':'not ready - open Codex and sign in with ChatGPT')}
const local=config('local'),tags=await check('http://127.0.0.1:11434/api/tags')
line('Local runtime',tags?'reachable on loopback':'not running - use Local-AI-Setup.exe or restart JARVIS')
line('Local model',tags?.models?.some(m=>m.name===(local.model||'qwen3:1.7b'))?'downloaded':'not found by the running runtime')
line('Local link',local.runtimePath?(existsSync(local.runtimePath)?'portable runtime found':'portable path missing - rerun local setup'):local.enabled?'using installed Ollama':'not enabled in this app installation')
line('Windows controller',existsSync(join(root,'PcControl.exe'))?'installed':'missing - reinstall JARVIS update')
if(process.argv.includes('--local-test')&&tags){
 console.log('Testing local text inference. First load may take longer...')
 const start=Date.now();let first=null,text='',last={}
 try{
  const r=await fetch('http://127.0.0.1:11434/api/chat',{method:'POST',signal:AbortSignal.timeout(90000),headers:{'content-type':'application/json'},body:JSON.stringify({model:local.model||'qwen3:1.7b',stream:true,think:false,keep_alive:'5m',messages:[{role:'user',content:'Reply with exactly: JARVIS local ready.'}],options:{num_ctx:2048,num_predict:32,num_thread:4}})})
  if(!r.ok)throw new Error('HTTP '+r.status)
  const decoder=new TextDecoder();let buffer=''
  for await(const bytes of r.body){buffer+=decoder.decode(bytes,{stream:true});let at;while((at=buffer.indexOf('\n'))>=0){const row=buffer.slice(0,at);buffer=buffer.slice(at+1);if(!row)continue;const v=JSON.parse(row);if(v.error)throw new Error(v.error);if(v.message?.content){first??=Date.now()-start;text+=v.message.content}if(v.done)last=v}}
  if(!last.done)throw new Error('Incomplete reply')
  line('Local reply',text.trim().slice(0,180));line('Local first text',first+' ms');line('Local total time',(Date.now()-start)+' ms')
  if(last.eval_duration)line('Local generation speed',(last.eval_count/(last.eval_duration/1e9)).toFixed(1)+' tokens/second')
 }catch(error){line('Local test','FAILED: '+error.message.slice(0,250)+'; close unused apps if memory is low, then retry.')}
}
mkdirSync(data,{recursive:true});writeFileSync(join(data,'diagnostics.json'),JSON.stringify(report,null,2))
console.log('\nSaved workspace/diagnostics.json. No keys or conversation history are included.')
