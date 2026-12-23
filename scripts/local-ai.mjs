import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,writeFileSync,openSync,readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url)),data=join(root,'workspace')
let localConfig={};try{localConfig=JSON.parse(readFileSync(join(data,'local.json'),'utf8'))}catch{}
const portable=localConfig.runtimePath?dirname(localConfig.runtimePath):fileURLToPath(new URL('../../../local-ai',import.meta.url))
export function findOllama(){
  const paths=[join(portable,'ollama.exe'),join(data,'local-ai','ollama.exe'),join(homedir(),'AppData','Local','Programs','Ollama','ollama.exe')]
  for(const path of paths)if(existsSync(path))return path
  return null
}
export async function startLocal(){
  try {const r=await fetch('http://127.0.0.1:11434/api/version',{signal:AbortSignal.timeout(1500)});if(r.ok)return null}catch{}
  const executable=findOllama();if(!executable)return null
  mkdirSync(data,{recursive:true});const log=openSync(join(data,'local-ai.log'),'a')
  const isPortable=executable===join(portable,'ollama.exe')
  if(isPortable)mkdirSync(join(portable,'profile'),{recursive:true})
  const child=spawn(executable,['serve'],{windowsHide:true,env:{...process.env,...(isPortable?{USERPROFILE:join(portable,'profile')}:{}),OLLAMA_HOST:'127.0.0.1:11434',OLLAMA_MODELS:isPortable?join(portable,'models'):join(data,'local-models'),OLLAMA_NO_CLOUD:'1',OLLAMA_NUM_PARALLEL:'1',OLLAMA_MAX_LOADED_MODELS:'1'},stdio:['ignore',log,log]})
  child.on('error',()=>console.error('Could not start local AI. See workspace/local-ai.log.'))
  return child
}
async function setup(){
  if(!findOllama())throw new Error('Install Ollama from https://ollama.com/download/windows, then run Local-AI-Setup.cmd again.')
  const runtime=await startLocal();runtime?.unref()
  let ready=false
  for(let i=0;i<30;i++){try{const r=await fetch('http://127.0.0.1:11434/api/version',{signal:AbortSignal.timeout(1000)});if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}
  if(!ready)throw new Error('Ollama did not start. Check workspace/local-ai.log.')
  console.log('Downloading qwen3:1.7b (~1.4 GB). Keep this window open.')
  const r=await fetch('http://127.0.0.1:11434/api/pull',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({model:'qwen3:1.7b',stream:true})})
  if(!r.ok)throw new Error('Model download could not start.')
  const decoder=new TextDecoder();let buffer='',success=false,last=0
  for await(const bytes of r.body){buffer+=decoder.decode(bytes,{stream:true});let at;while((at=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,at);buffer=buffer.slice(at+1);if(!line)continue;const value=JSON.parse(line);if(value.error)throw new Error(value.error);if(value.status==='success')success=true;if(Date.now()-last>2000||value.status==='success'){console.log(value.status+(value.total?' '+Math.round((value.completed||0)/value.total*100)+'%':''));last=Date.now()}}}
  if(!success)throw new Error('Model download did not finish. Run setup again to resume.')
  const config={enabled:true,model:'qwen3:1.7b',...(existsSync(join(portable,'ollama.exe'))?{runtimePath:join(portable,'ollama.exe')}:{})}
  writeFileSync(join(data,'local.json'),JSON.stringify(config))
  if(config.runtimePath)writeFileSync(join(portable,'ready.json'),JSON.stringify(config))
  console.log('Local AI is ready. Restart JARVIS, then choose Local / offline chat. The first reply loads the model into RAM.')
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])setup().catch(error=>{console.error(error.message);process.exitCode=1})
