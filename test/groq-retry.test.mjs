import {test} from 'node:test'
import assert from 'node:assert/strict'
import {retryGroqStream,retryDelay} from '../bridge/groq-retry.mjs'
import {sse} from '../bridge/groq.mjs'
const ok=()=>new Response('data: {"choices":[{"delta":{"content":"Done"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n')
async function collect(request,extra={}) {const chunks=[];for await(const c of retryGroqStream({request,options:{},parse:sse,key:Math.random(),signal:new AbortController().signal,wait:async()=>{},...extra}))chunks.push(c);return chunks}
test('network and server errors recover with backoff; auth errors do not retry',async()=>{
 let count=0;const waits=[]
 assert.equal((await collect(async()=>{if(++count===1)throw new TypeError('network');if(count===2)return new Response('',{status:503});return ok()},{wait:async ms=>waits.push(ms)})).length,1)
 assert.deepEqual(waits,[1000,2000]);count=0
 await assert.rejects(collect(async()=>{count++;return new Response('private',{status:401})}),/rejected the API key/);assert.equal(count,1)
})
test('rate limits respect numeric and HTTP-date Retry-After, and long cooldowns stop',async()=>{
 assert.equal(retryDelay('12',0),12000);assert.equal(retryDelay('Thu, 01 Jan 1970 00:00:10 GMT',0,0),10000)
 let count=0;await assert.rejects(collect(async()=>{count++;return new Response('',{status:429,headers:{'retry-after':'3600'}})}),/five-minute/);assert.equal(count,1)
})
test('partial streams are not replayed; stop cancels a pending retry',async()=>{
 let count=0;await assert.rejects(collect(async()=>{count++;return new Response('data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n')}),/partial response/);assert.equal(count,1)
 const control=new AbortController();count=0
 await assert.rejects(collect(async()=>{count++;return new Response('',{status:503})},{signal:control.signal,wait:async()=>{control.abort();control.signal.throwIfAborted()}}),/abort/i);assert.equal(count,1)
})
