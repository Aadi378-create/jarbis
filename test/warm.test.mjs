import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createPersistentSpawner } from '../bridge/warm-spawner.mjs'
import { mapAgyEvent } from '../bridge/antigravity.mjs'

test('Two voice turns reuse one native agent without repeating the history or persona', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'jarvis-warm-'))
  writeFileSync(join(cwd,'config.json'), JSON.stringify({mcpServers:{jarvis:{httpUrl:'http://127.0.0.1:1/token'}}}))
  writeFileSync(join(cwd,'system.md'), 'PERSONA')
  let starts=0
  const received=[]
  const launch=()=>{
    starts++
    const child=new EventEmitter()
    child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough()
    child.stdin.on('data',chunk=>{
      received.push(JSON.parse(chunk.toString()))
      setImmediate(()=>child.stdout.write(JSON.stringify({event:'result',result:{status:'SUCCESS',response:'Answer '+received.length}})+'\n'))
    })
    child.kill=()=>{child.stdout.end();queueMicrotask(()=>child.emit('close',0));return true}
    return child
  }
  const spawner=createPersistentSpawner(launch,{mapAgyEvent,makeAgyWorkspace:()=>{}})
  const options={cwd,env:{GEMINI_CLI_SYSTEM_SETTINGS_PATH:join(cwd,'config.json'),GEMINI_SYSTEM_MD:join(cwd,'system.md')}}
  async function turn(text) {
    const child=spawner('node',['agy.exe'],options)
    const ended=new Promise(resolve=>child.once('close',resolve))
    child.setUserText(text)
    child.stdin.end('HISTORY\nUSER: '+text)
    let data=''
    for await(const chunk of child.stdout) data+=chunk
    await ended
    return data
  }
  try {
    assert.match(await turn('one'),/Answer 1/)
    assert.match(await turn('two'),/Answer 2/)
    assert.equal(starts,1)
    assert.match(received[0].message.content,/PERSONA/)
    assert.equal(received[1].message.content,'two')
  } finally {spawner.close();rmSync(cwd,{recursive:true,force:true})}
})

test('Interrupt releases a turn even if the native process emits late text', async()=>{
  const cwd=mkdtempSync(join(tmpdir(),'jarvis-warm-'))
  writeFileSync(join(cwd,'config.json'),JSON.stringify({mcpServers:{jarvis:{httpUrl:'http://127.0.0.1:1'}}}))
  writeFileSync(join(cwd,'system.md'),'PERSONA')
  let starts=0
  const spawner=createPersistentSpawner(()=>{
    starts++
    const child=new EventEmitter()
    child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough()
    child.stdin.resume()
    child.kill=()=>{setImmediate(()=>{child.stdout.write(JSON.stringify({event:'result',result:{status:'SUCCESS',response:'STALE'}})+'\n');child.emit('close',0)});return true}
    return child
  },{mapAgyEvent,makeAgyWorkspace:()=>{}})
  const opts={cwd,env:{GEMINI_CLI_SYSTEM_SETTINGS_PATH:join(cwd,'config.json'),GEMINI_SYSTEM_MD:join(cwd,'system.md')}}
  try {
    const first=spawner('node',['agy.exe'],opts)
    const ended=new Promise(resolve=>first.once('close',resolve))
    first.stdin.end('one');first.kill('SIGTERM');await ended
    const second=spawner('node',['agy.exe'],opts)
    assert.equal(starts,2)
    assert.equal(second.stdout.readableLength,0)
  } finally {spawner.close();rmSync(cwd,{recursive:true,force:true})}
})

