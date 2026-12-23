import test from 'node:test'
import assert from 'node:assert/strict'
import {query} from '../bridge/groq.mjs'
const profile={id:'moonshotai.kimi-k2.5',route:'mantle',region:'ap-southeast-2'}
const key='dummy-only'
async function run(fetch, text='What is 2+2?', options={}){
 async function* prompt(){yield {message:{content:text},model:profile}}
 const q=query({prompt:prompt(),options:{mcpServers:{},...options}},{config:{bedrock:true,apiKey:'aws-synthetic',gemini:{enabled:true,apiKey:key,model:'gemini-3.5-flash-lite'}},fetch})
 const events=[];for await(const event of q)events.push(event);return events
}
test('account restriction falls back once without forwarding AWS credentials, private context or tool schemas',async()=>{
 let calls=0
 const events=await run(async(url,opts)=>{
  calls++
  if(calls===1){assert.match(url,/amazonaws|api.aws/);return new Response('Access to Amazon Bedrock is not allowed for this account type.',{status:400})}
  assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent')
  assert.equal(opts.redirect,'error');assert.equal(opts.headers['x-goog-api-key'],key)
  const body=JSON.parse(opts.body);assert.equal(body.contents[0].parts[0].text,'What is 2+2?')
  assert.equal(body.tools,undefined);assert.ok(!JSON.stringify(opts).includes('aws-synthetic'))
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'4'}]}}]})
 })
 assert.equal(calls,2);assert.ok(events.some(e=>e.type==='provider_status'&&e.name.includes('Gemini backup')));assert.equal(events.find(e=>e.type==='result').result,'4')
})
test('a completed Bedrock response never triggers Gemini',async()=>{
 let calls=0;const events=await run(async()=>{calls++;return new Response('data: {"choices":[{"delta":{"content":"Bedrock"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n')})
 assert.equal(calls,1);assert.equal(events.find(e=>e.type==='result').result,'Bedrock')
})
test('failed stream after response begins is never sent to Gemini',async()=>{
 let calls=0;const events=await run(async()=>{calls++;return new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\ndata: {"error":true}\n')})
 assert.equal(calls,1);assert.equal(events.find(e=>e.type==='result').subtype,'error_during_execution')
})
test('Gemini 429 is surfaced without retrying or leaking provider body',async()=>{
 let calls=0;const events=await run(async()=>{calls++;return new Response('private server body',{status:calls===1?403:429})})
 assert.equal(calls,2);assert.match(events.find(e=>e.type==='result').errors[0],/HTTP 429/);assert.ok(!JSON.stringify(events).includes('private server body'))
})
