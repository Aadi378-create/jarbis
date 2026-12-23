import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pcServer,projectPath} from '../bridge/pc.mjs'

test('Rejected file edits leave the existing project untouched',async()=>{
  const workspace=mkdtempSync(join(tmpdir(),'jarvis-pc-'))
  try {
    let requests=0
    const server=pcServer(async()=>{requests++;return {approved:false}},workspace)
    const file=join(workspace,'projects','example.txt')
    writeFileSync(file,'original')
    const edit=server.tools.find(t=>t.name==='write_file')
    await assert.rejects(edit.handler({path:'example.txt',content:'changed'}),/declined/)
    assert.equal(readFileSync(file,'utf8'),'original')
    assert.equal(requests,1)
  } finally {rmSync(workspace,{recursive:true,force:true})}
})
test('Project paths refuse traversal and known credential file names',()=>{
  const workspace=mkdtempSync(join(tmpdir(),'jarvis-pc-'))
  try {
    assert.throws(()=>projectPath(workspace,'../outside.txt'),/inside/)
    assert.throws(()=>projectPath(workspace,'.env.local'),/Credential/)
    assert.equal(projectPath(workspace,'notes.txt'),resolve(workspace,'notes.txt'))
  } finally {rmSync(workspace,{recursive:true,force:true})}
})
test('Stop invalidates approval requests that are still pending',async()=>{
  const workspace=mkdtempSync(join(tmpdir(),'jarvis-pc-'))
  try {
    let approve
    const server=pcServer(()=>new Promise(resolve=>{approve=resolve}),workspace)
    const edit=server.tools.find(t=>t.name==='write_file')
    const pending=edit.handler({path:'notes.txt',content:'no'})
    server.stop();approve({approved:true})
    await assert.rejects(pending,/stopped/)
  } finally {rmSync(workspace,{recursive:true,force:true})}
})

