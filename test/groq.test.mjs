import { test } from 'node:test'
import assert from 'node:assert/strict'
import { query, sse, selectTools, requestMode } from '../bridge/groq.mjs'
import { tool, createSdkMcpServer } from '../bridge/mcp-tools.mjs'

function response(chunks, status = 200) {
  return new Response(chunks.map((chunk) => 'data: ' + JSON.stringify(chunk) + '\n\n').join('') + 'data: [DONE]\n\n', {status})
}
const text = (value) => ({choices:[{delta:{content:value}}]})
const done = {choices:[{delta:{},finish_reason:'stop'}]}
async function* prompt() { yield { message: { content:'Hello' } } }

test('Groq streams directly, hides reasoning, and keeps the key in the server request', async () => {
  let body
  const session = query({prompt:prompt(),options:{mcpServers:{}}}, {config:{apiKey:'test-key'},fetch:async (_url,request)=>{
    body=JSON.parse(request.body)
    assert.equal(request.headers.authorization,'Bearer test-key')
    return response([{choices:[{delta:{reasoning:'private'}}]},text('Hello Aadi.'),done])
  }})
  const events=[]; for await (const event of session) events.push(event)
  assert.equal(body.reasoning_effort,'low');assert.equal(body.include_reasoning,false)
  assert.equal(events.find((e)=>e.type==='result').result,'Hello Aadi.')
  assert.ok(!JSON.stringify(events).includes('private'));assert.ok(!JSON.stringify(events).includes('test-key'))
})

test('Fragmented tool calls pass through the existing policy before execution', async () => {
  let calls=0, ran=false
  const server=createSdkMcpServer({name:'jarvis_pc',tools:[tool('demo','Demo',{},async()=>{ran=true;return {content:[]}})]})
  const session=query({prompt:prompt(),options:{mcpServers:{jarvis_pc:server},canUseTool:async()=>({behavior:'deny',message:'Denied'})}},
    {config:{apiKey:'test'},fetch:async(_url,request)=>{
      calls++
      if(calls===1)return response([
        {choices:[{delta:{tool_calls:[{index:0,id:'c1',function:{name:'jarvis_pc__demo',arguments:'{'}}]}}]},
        {choices:[{delta:{tool_calls:[{index:0,function:{arguments:'}'}}]},finish_reason:'tool_calls'}]},
      ])
      const messages=JSON.parse(request.body).messages
      assert.match(messages.at(-1).content,/Denied/)
      return response([text('The action was denied.'),done])
    }})
  for await(const _event of session) {}
  assert.equal(ran,false);assert.equal(calls,2)
})

test('Free plan errors retry three times without leaking a response body',async()=>{
  let calls=0
  const session=query({prompt:prompt(),options:{mcpServers:{}}},{config:{apiKey:'secret'},wait:async()=>{},fetch:async()=>{calls++;return new Response('secret',{status:429})}})
  let result;for await(const event of session)if(event.type==='result')result=event
  assert.match(result.errors[0],/retries exhausted/);assert.equal(calls,4);assert.ok(!JSON.stringify(result).includes('secret'))
})

test('SSE survives arbitrary network chunk boundaries',async()=>{
  async function* bytes(){for(const part of ['da','ta: {"ok":','true}\r','\n\r\ndata: [DONE]\n'])yield new TextEncoder().encode(part)}
  const events=[];for await(const event of sse(bytes()))events.push(event)
  assert.deepEqual(events,[{ok:true}])
})

test('A retry after a successful PC tool preserves its result without repeating the action',async()=>{
  let count=0,ran=0
  const server=createSdkMcpServer({name:'jarvis_pc',tools:[tool('demo','Demo',{},async()=>{ran++;return {content:[{type:'text',text:'Completed'}]}})]})
  const session=query({prompt:prompt(),options:{mcpServers:{jarvis_pc:server}}},{config:{apiKey:'test'},wait:async()=>{},fetch:async(_url,request)=>{
    if(++count===1)return response([{choices:[{delta:{tool_calls:[{index:0,id:'c1',function:{name:'jarvis_pc__demo',arguments:'{}'}}]},finish_reason:'tool_calls'}]}])
    assert.equal(ran,1);assert.match(JSON.parse(request.body).messages.at(-1).content,/Completed/)
    if(count===2)return new Response('',{status:503})
    return response([text('Done.'),done])
  }})
  let result;for await(const event of session)if(event.type==='result')result=event
  assert.equal(result.result,'Done.');assert.equal(ran,1)
})

test('Stop aborts an inference request without retrying',async()=>{
  let session,aborted=false
  session=query({prompt:prompt(),options:{mcpServers:{}}},{config:{apiKey:'test'},fetch:async(_url,request)=>{
    queueMicrotask(()=>session.interrupt())
    return new Promise((_resolve,reject)=>request.signal.addEventListener('abort',()=>{aborted=true;reject(new Error('abort'))},{once:true}))
  }})
  let result;for await(const event of session)if(event.type==='result')result=event
  assert.equal(aborted,true);assert.match(result.errors[0],/Interrupted/)
})

test('Optional tool schemas are loaded on demand without removing their capabilities',()=>{
 const entry=(name)=>({name,description:'A detailed description '.repeat(30),inputSchema:{type:'object',properties:{}}})
 const selection=selectTools([entry('jarvis_pc__desktop'),entry('jarvis_ui__ui_theme'),entry('jarvis_eyes__look')])
 assert.equal(selection.tools.length,2)
 assert.ok(!selection.tools.some((t)=>t.function.name==='jarvis_eyes__look'))
 selection.load(['jarvis_eyes__look'])
 assert.ok(selection.tools.some((t)=>t.function.name==='jarvis_eyes__look'))
 assert.throws(()=>selection.load(['unknown']),/Unknown/)
})

test('A provider cooldown is respected before automatic retries and subsequent turns',async()=>{
 async function* twice(){yield {message:{content:'one'}};yield {message:{content:'two'}}}
 let calls=0
 const waits=[]
 const session=query({prompt:twice(),options:{mcpServers:{}}},{config:{apiKey:'cooldown-test'},wait:async ms=>{waits.push(ms)},fetch:async()=>{
   calls++;return new Response('',{status:429,headers:{'retry-after':'20'}})
 }})
 const errors=[];for await(const event of session)if(event.type==='result')errors.push(event.errors[0])
 assert.equal(calls,8);assert.equal(errors.length,2)
 assert.ok(waits.length>=7);assert.ok(waits.every(ms=>ms>19000&&ms<=20000))
 assert.match(errors[0],/retries exhausted/)
})

test('Deeper mode selects 120B while keeping the internal marker out of the conversation',async()=>{
 assert.deepEqual(requestMode('Hello'),{text:'Hello',model:'openai/gpt-oss-20b',effort:'low'})
 async function* prompt(){yield {message:{content:'[JARVIS_DEEP]\nExplain this code'}}}
 const session=query({prompt:prompt(),options:{mcpServers:{}}},{config:{apiKey:'deep-mode-test'},fetch:async(url,args)=>{
   const body=JSON.parse(args.body)
   assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
   assert.equal(body.model,'openai/gpt-oss-120b');assert.equal(body.reasoning_effort,'medium')
   assert.ok(!args.body.includes('[JARVIS_DEEP]'))
   return response([text('Here is an explanation.'),done])
 }})
 for await(const _event of session){}
})
