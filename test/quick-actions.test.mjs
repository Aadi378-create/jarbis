import {test} from 'node:test'
import assert from 'node:assert/strict'
import {quickAction} from '../bridge/quick-actions.mjs'
import {query} from '../bridge/groq.mjs'
import {tool,createSdkMcpServer} from '../bridge/mcp-tools.mjs'
import {z} from 'zod'
test('Only exact, unambiguous app launches use the quick path',()=>{
 assert.deepEqual(quickAction('Please open Notepad.'),{action:'open',name:'notepad'})
 assert.deepEqual(quickAction('Jarvis, open the calculator app please!'),{action:'open',name:'calculator'})
 for(const value of ['open notepad and delete my files','open https://example.com','How do I open notepad?','open notepad; calc','close notepad'])assert.equal(quickAction(value),null)
})
test('A quick command executes through policy once without calling a cloud model',async()=>{
 let executions=0
 const pc=createSdkMcpServer({name:'jarvis_pc',tools:[tool('desktop','Desktop',{action:z.string(),name:z.string()},async(args)=>{executions++;assert.deepEqual(args,{action:'open',name:'calculator'});return {content:[{type:'text',text:'opened'}]}})]})
 async function* prompt(){yield {message:{content:'Open calculator'}}}
 const session=query({prompt:prompt(),options:{mcpServers:{jarvis_pc:pc}}},{config:{},fetch:async()=>{throw new Error('Must not call cloud')}})
 let result;for await(const event of session)if(event.type==='result')result=event
 assert.equal(executions,1);assert.equal(result.result,'Opened calculator.')
})
test('A quick command never claims success when the policy denies it',async()=>{
 let executions=0
 const pc=createSdkMcpServer({name:'jarvis_pc',tools:[tool('desktop','Desktop',{},async()=>{executions++;return {content:[]}})]})
 async function* prompt(){yield {message:{content:'Open paint'}}}
 const session=query({prompt:prompt(),options:{mcpServers:{jarvis_pc:pc},canUseTool:async()=>({behavior:'deny',message:'Denied'})}},{config:{}})
 let result;for await(const event of session)if(event.type==='result')result=event
 assert.equal(executions,0);assert.notEqual(result.subtype,'success')
})
