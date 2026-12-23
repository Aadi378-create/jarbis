import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tsImport} from 'tsx/esm/api'

test('Concurrent microphone requests are shared and stopping cancels a pending capture',async()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 let resolve,calls=0,stopped=0
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia(){calls++;return new Promise((done)=>{resolve=done})}}}})
 try{
   const audio=await tsImport('../src/lib/audio.ts',import.meta.url)
   const first=audio.getMic(),second=audio.getMic()
   assert.equal(calls,1)
   audio.stopMic()
   resolve({getTracks:()=>[{stop(){stopped++}}]})
   const results=await Promise.allSettled([first,second])
   assert.ok(results.every((result)=>result.status==='rejected'))
   assert.equal(stopped,1)
 }finally{if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator}
})
