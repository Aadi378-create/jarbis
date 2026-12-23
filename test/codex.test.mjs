import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codingRoute, codexEnvironment, codexArgs, runCodex, codingInstructions } from '../bridge/codex.mjs'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { query } from '../bridge/groq.mjs'

test('coding routing keeps chat and circuit generation on Groq; explicit selector supports followups',()=>{
  assert.equal(codingRoute('Hello, how are you?').codex,false)
  assert.equal(codingRoute('Build a Python project for a calculator').codex,true)
  assert.equal(codingRoute('Create a Logisim circuit project').codex,false)
  assert.deepEqual(codingRoute('[JARVIS_CODEX]\nNow add a button'),{text:'Now add a button',codex:true})
})
test('App replica requests route to building while questions stay conversational',()=>{
 for(const text of ['Make a replica of Swiggy','Build me an app like Swiggy','Clone Swiggy','Please remake Spotify','Create a food delivery website'])assert.equal(codingRoute(text).codex,true,text)
 for(const text of ['How do I make a replica of Swiggy?','Explain how to build an app','What is Swiggy?'])assert.equal(codingRoute(text).codex,false,text)
 const instructions=codingInstructions('Make a replica of Swiggy')
 assert.match(instructions,/functional navigation/);assert.match(instructions,/demo checkout/);assert.match(instructions,/127.0.0.1:8792/)
})
test('Codex requires subscription auth and strips API billing environment',()=>{
  const env=codexEnvironment({OPENAI_API_KEY:'secret',CODEX_API_KEY:'secret',openai_base_url:'other',PATH:'keep'})
  assert.deepEqual(env,{PATH:'keep'})
  const args=codexArgs('C:\\projects',false)
  assert.ok(args.includes('forced_login_method="chatgpt"'));assert.ok(args.includes('--ignore-user-config'))
  assert.ok(args.includes('workspace-write'));assert.ok(codexArgs('C:\\projects',true).includes('danger-full-access'))
})
test('coding bypasses Groq billing and streams through the existing session',async()=>{
  async function* prompt(){yield {message:{content:'[JARVIS_CODEX]\nCreate a calculator'}}}
  let ran=false
  const session=query({prompt:prompt(),options:{cwd:'test',mcpServers:{}}},{config:{},fetch:async()=>{throw new Error('Groq must not be called')},runCodex:async({task,onText,signal})=>{
    ran=true;assert.ok(task.includes('Create a calculator'));assert.ok(!task.includes('[JARVIS_CODEX]'));assert.equal(signal.aborted,false);onText('Created calculator.');return 'Created calculator.'
  }})
  const events=[];for await(const event of session)events.push(event)
  assert.ok(ran);assert.equal(events.find(e=>e.type==='result').result,'Created calculator.')
})
test('official CLI events produce an answer; API-key login is refused before work starts',async()=>{
  let starts=0
  function launcher(chatgpt){return (_exe,args)=>{
    starts++;const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.stdin=new PassThrough();child.kill=()=>child.emit('close',1)
    setImmediate(()=>{if(args[0]==='login')child.stderr.write(chatgpt?'Logged in using ChatGPT':'Logged in using an API key');else child.stdout.write(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'Created and checked.'}})+'\n');child.emit('close',0)})
    return child
  }}
  const cwd=mkdtempSync(join(tmpdir(),'jarvis-codex-test-'))
  assert.equal(await runCodex({task:'Test',cwd,executable:'fake',launch:launcher(true)}),'Created and checked.')
  starts=0;await assert.rejects(runCodex({task:'Test',cwd,executable:'fake',launch:launcher(false)}),/ChatGPT login/);assert.equal(starts,1)
})
