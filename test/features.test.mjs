import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {memoryStore} from '../bridge/memory.mjs'
import {describeImages,query} from '../bridge/groq.mjs'
import {browserUrl} from '../bridge/browser-tools.mjs'
import {browserTools} from '../bridge/browser-tools.mjs'
import {createServer} from 'node:http'
import {WebSocketServer} from 'ws'
import {desktopTools} from '../bridge/desktop-tools.mjs'

test('Memory survives a new instance, replaces outdated topics and can be forgotten',()=>{
 const root=mkdtempSync(join(tmpdir(),'jarvis-memory-'))
 try {
  const first=memoryStore(root).remember({topic:'preferred editor',text:'I prefer VS Code',kind:'preference'})
  const fresh=memoryStore(root);assert.equal(fresh.search('editor')[0].id,first.id)
  fresh.remember({topic:'preferred editor',text:'I prefer Notepad',kind:'preference'})
  assert.equal(fresh.search()[0].text,'I prefer Notepad');assert.equal(fresh.search().length,1)
  assert.equal(fresh.forget(first.id),true);assert.deepEqual(memoryStore(root).search(),[])
 }finally{rmSync(root,{recursive:true,force:true})}
})
test('Credential memories are refused and corrupt memory is preserved',()=>{
 const root=mkdtempSync(join(tmpdir(),'jarvis-memory-'))
 try {
  const store=memoryStore(root)
  assert.throws(()=>store.remember({topic:'key',text:'api_key=abcd'}),/Credentials/)
  writeFileSync(join(root,'memory.json'),'{bad')
  assert.throws(()=>store.remember({topic:'note',text:'hello'}),/preserved/)
 }finally{rmSync(root,{recursive:true,force:true})}
})
test('A fresh conversation retrieves persisted memories as labeled reference data',async()=>{
 const root=mkdtempSync(join(tmpdir(),'jarvis-recall-'))
 try{
   memoryStore(root).remember({topic:'editor',text:'Preferred editor is VS Code',kind:'preference'})
   async function* prompt(){yield {message:{content:'Which editor do I prefer?'}}}
   const session=query({prompt:prompt(),options:{cwd:root,mcpServers:{}}},{config:{apiKey:'test'},fetch:async(_url,args)=>{
     const messages=JSON.parse(args.body).messages
     assert.ok(messages.some((m)=>m.content.includes('Saved reference data')&&m.content.includes('VS Code')))
     return new Response('data: '+JSON.stringify({choices:[{delta:{content:'VS Code.'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')
   }})
   let result;for await(const event of session)if(event.type==='result')result=event
   assert.equal(result.result,'VS Code.')
 }finally{rmSync(root,{recursive:true,force:true})}
})
test('Camera images are routed to a vision model and replaced by text observations',async()=>{
 let body
 const result=await describeImages({content:[{type:'image',data:'YWJj',mimeType:'image/jpeg'}]},'What am I holding?',{apiKey:'test'},async(_url,args)=>{
  body=JSON.parse(args.body);return Response.json({choices:[{message:{content:'A blue book.'}}]})
 },new AbortController().signal)
 assert.equal(body.model,'qwen/qwen3.8-27b')
 assert.match(body.messages[1].content[1].image_url.url,/^data:image\/jpeg;base64,/)
 assert.match(result.content[0].text,/blue book/);assert.ok(!JSON.stringify(result).includes('YWJj'))
})
test('Corrupt saved context does not disable ordinary conversation',async()=>{
 const root=mkdtempSync(join(tmpdir(),'jarvis-corrupt-'))
 try{
   writeFileSync(join(root,'memory.json'),'{broken')
   async function* prompt(){yield {message:{content:'Hello'}}}
   const session=query({prompt:prompt(),options:{cwd:root,mcpServers:{}}},{config:{apiKey:'corruption-test'},fetch:async(_url,args)=>{
     assert.ok(JSON.parse(args.body).messages.some((m)=>m.content.includes('Saved memory is currently unavailable')))
     return new Response('data: '+JSON.stringify({choices:[{delta:{content:'Hello.'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')
   }})
   let result;for await(const event of session)if(event.type==='result')result=event
   assert.equal(result.result,'Hello.')
 }finally{rmSync(root,{recursive:true,force:true})}
})
test('Browser refuses file URLs, script URLs and embedded credentials',()=>{
 for(const url of ['file:///C:/secret','javascript:alert(1)','https://user:pass@example.com'])assert.throws(()=>browserUrl(url))
 assert.equal(browserUrl('https://example.com'),'https://example.com/')
})
test('Denied Windows actions never launch a native process',async()=>{
 let launched=false
 const [desktop]=desktopTools(async()=>{throw Error('Denied')},new Set(),()=>{launched=true})
 await assert.rejects(desktop.handler({action:'open',name:'notepad'}),/Denied/)
 assert.equal(launched,false)
})

test('Managed browser reads only its saved local instance and uses the CDP connection',async(t)=>{
 const root=mkdtempSync(join(tmpdir(),'jarvis-browser-'))
 const browserSocket='ws://127.0.0.1:9223/devtools/browser/test-instance'
 writeFileSync(join(root,'browser-instance.json'),JSON.stringify({webSocketDebuggerUrl:browserSocket}))
 const server=createServer((req,res)=>{
   res.setHeader('content-type','application/json')
   if(req.url==='/json/version')res.end(JSON.stringify({webSocketDebuggerUrl:browserSocket}))
   else res.end(JSON.stringify([{id:'tab-1',type:'page',webSocketDebuggerUrl:'ws://127.0.0.1:9223/devtools/page/test'}]))
 })
 const sockets=new WebSocketServer({server})
 sockets.on('error',()=>{}) // The server listener below handles occupied-port errors explicitly.
 sockets.on('connection',(socket)=>socket.on('message',(raw)=>{
   const msg=JSON.parse(raw);assert.equal(msg.method,'Runtime.evaluate')
   socket.send(JSON.stringify({id:msg.id,result:{result:{value:{title:'Test page',text:'Visible page contents'}}}}))
 }))
 try{
   try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(9223,'127.0.0.1',resolve)})}
   catch(error){if(error.code==='EADDRINUSE'){t.skip('A browser already uses port 9223.');return}throw error}
   const [browser]=browserTools(async()=>()=>{},root)
   const result=await browser.handler({action:'read',tab:'tab-1'})
   assert.match(result.content[0].text,/Visible page contents/)
 }finally{
   for(const socket of sockets.clients)socket.terminate()
   sockets.close();server.closeAllConnections();await new Promise((resolve)=>server.close(resolve))
   rmSync(root,{recursive:true,force:true})
 }
})
