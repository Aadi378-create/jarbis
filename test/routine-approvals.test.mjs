import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pcServer, routineShell } from '../bridge/pc.mjs'
import { routineDesktop } from '../bridge/desktop-tools.mjs'
import { publicYoutube } from '../bridge/browser-tools.mjs'

test('local list and file read are prompt-free, while credential reads and edits are gated',async()=>{
 const ws=mkdtempSync(join(tmpdir(),'jarvis-routine-'))
 let approvals=0
 try{
  const pc=pcServer(async()=>{approvals++;return {approved:false}},ws)
  const call=(name,args)=>pc.tools.find(t=>t.name===name).handler(args)
  const root=join(ws,'projects')
  writeFileSync(join(root,'notes.txt'),'Test content')
  writeFileSync(join(root,'secrets.json'),'Unavailable')
  assert.match((await call('list_files',{path:'.'})).content[0].text,/notes\.txt/)
  assert.equal((await call('read_file',{path:'notes.txt'})).content[0].text,'Test content')
  await assert.rejects(call('read_file',{path:'secrets.json'}),/Credential/)
  assert.equal(approvals,0)
  await assert.rejects(call('write_file',{path:'notes.txt',content:'no'}),/declined/)
  await assert.rejects(call('run_command',{command:'Write-Output ok',folder:'.'}),/declined/)
  assert.equal(approvals,2)
  assert.equal(pc.tools.some(t=>t.name==='phone'),false)
  const remote=pcServer(async()=>{approvals++;return {approved:false}},ws,undefined,undefined,{remoteGuard:async()=>{}})
  await assert.rejects(remote.tools.find(t=>t.name==='list_files').handler({path:'.'}),/declined/)
  assert.equal(approvals,3)
 }finally{rmSync(ws,{recursive:true,force:true})}
})

test('only listed desktop launches and public YouTube navigation qualify',()=>{
 assert.equal(routineDesktop({action:'open',name:'Calculator'}),true)
 assert.equal(routineDesktop({action:'windows'}),true)
 assert.equal(routineDesktop({action:'open',name:'Unknown app'}),false)
 assert.equal(routineDesktop({action:'type'}),false)
 for(const uri of ['https://www.youtube.com/watch?v=abcdefghijk','https://www.youtube.com/results?search_query=thin+tech','https://www.youtube.com/@Mrwhosetheboss'])assert.equal(publicYoutube(uri),true)
 for(const uri of ['http://www.youtube.com/','https://www.youtube.com.evil.example/','https://www.youtube.com/redirect','https://www.youtube.com/watch?v=abcdefghijk&next=https://example.com','https://www.youtube.com/account','http://127.0.0.1/'])assert.equal(publicYoutube(uri),false)
})
test('shell checks are exact; chaining, scripts, unknown shells and arbitrary reads are not auto-approved',()=>{
 assert.equal(routineShell('powershell',' Get-Date '),true)
 assert.equal(routineShell('cmd','VER'),true)
 assert.equal(routineShell('cmd','ver & echo change'),false)
 assert.equal(routineShell('powershell','Get-Date; Get-Content anything'),false)
 assert.equal(routineShell('powershell','Get-Process | Stop-Process'),false)
 assert.equal(routineShell('constructor','Get-Date'),false)
})