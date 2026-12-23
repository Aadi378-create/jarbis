import {test} from 'node:test'
import assert from 'node:assert/strict'
import {modelStream,localStream} from '../bridge/backup-models.mjs'
import {sse,query} from '../bridge/groq.mjs'
const success=()=>new Response('data: {"choices":[{"delta":{"content":"Backup answer"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n')
const localResponse=()=>new Response('{"message":{"content":"Offline answer"},"done":true}\n')
const options={body:JSON.stringify({model:'openai/gpt-oss-20b',messages:[{role:'user',content:'Hello'}],tools:[{type:'function',function:{name:'demo'}}]})}
async function collect(extra){const out=[];for await(const value of modelStream({options,parse:sse,signal:new AbortController().signal,...extra}))out.push(value);return out}
test('Groq rate limits switch straight to Gemini without forwarding the Groq key or unsupported flags',async()=>{
 const urls=[];let waited=false
 const result=await collect({config:{apiKey:'groq-secret',gemini:{enabled:true,apiKey:'google-secret'}},wait:async()=>{waited=true},request:async(url,args)=>{
  urls.push(url)
  if(url.includes('groq.com'))return new Response('',{status:429,headers:{'retry-after':'3600'}})
  assert.equal(args.headers.authorization,'Bearer google-secret');assert.ok(!JSON.stringify(args).includes('groq-secret'));const body=JSON.parse(args.body);assert.equal(body.model,'gemini-2.5-flash-lite');assert.ok(!('include_reasoning' in body));return success()
 }})
 assert.equal(urls.length,2);assert.equal(waited,false);assert.equal(result[0].choices[0].delta.content,'Backup answer')
})
test('Local selection uses only loopback with thinking off, bounded context, and no tools or credentials',async()=>{
 let count=0
 await collect({local:true,config:{apiKey:'secret'},request:async(url,args)=>{
  count++;assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.ok(!JSON.stringify(args).includes('secret'));const body=JSON.parse(args.body);assert.equal(body.think,false);assert.equal(body.options.num_ctx,4096);assert.ok(!body.tools);return localResponse()
 }})
 assert.equal(count,1)
})
test('Gemini failure falls back to local; partial cloud responses never switch providers',async()=>{
 let calls=0
 await collect({config:{gemini:{enabled:true,apiKey:'x'},local:{enabled:true}},request:async(url)=>{calls++;return url.includes('googleapis')?new Response('',{status:429}):localResponse()}});assert.equal(calls,2)
 calls=0;await assert.rejects(collect({config:{apiKey:'partial-key',gemini:{enabled:true,apiKey:'x'}},request:async()=>{calls++;return new Response('data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n')}}),/partial/);assert.equal(calls,1)
})
test('Explicit local coding requests do not route to Codex or Groq',async()=>{
 async function* prompt(){yield {message:{content:'[JARVIS_LOCAL]\nWrite a Python program'}}}
 const session=query({prompt:prompt(),options:{mcpServers:{}}},{config:{},runCodex:async()=>{throw new Error('Must not use cloud')},fetch:async url=>{assert.equal(url,'http://127.0.0.1:11434/api/chat');return localResponse()}})
 let result;for await(const event of session)if(event.type==='result')result=event
 assert.equal(result.result,'Offline answer')
})
test('Forced key-free mode uses only local inference even when the prompt requests coding or an app',async()=>{
 async function* prompt(){yield {message:{content:'Write a Python program'}};yield {message:{content:'Open WhatsApp'}}}
 let count=0;const results=[];const out=query({prompt:prompt(),options:{mcpServers:{}}},{config:{forceLocal:true,local:{enabled:true}},runCodex:async()=>{throw Error('Cloud coding must not run')},fetch:async(url,args)=>{assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.ok(!JSON.parse(args.body).tools);count++;return localResponse()}});for await(const event of out)if(event.type==='result')results.push(event.result);assert.equal(count,2);assert.deepEqual(results,['Offline answer','Offline answer'])
})
test('Local mode refuses cloud-tagged models before sending a request',async()=>{
 let called=false
 await assert.rejects(collect({local:true,config:{local:{model:'qwen3:cloud'}},request:async()=>{called=true;return localResponse()}}),/downloaded local model/)
 assert.equal(called,false)
})
