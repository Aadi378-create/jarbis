import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {buildCircuit,design} from '../bridge/logisim.mjs'
import {pcServer} from '../bridge/pc.mjs'

test('Half and full adders match independent arithmetic for every input',()=>{
 for(const name of ['half_adder','full_adder']){
   const graph=design(name), built=buildCircuit(graph)
   for(const row of built.rows){const n=graph.inputs.length,sum=row.slice(0,n).reduce((a,b)=>a+b,0);assert.equal(row[n],sum%2);assert.equal(row[n+1],sum>>1)}
   assert.match(built.circ,/<project source="2.7.1"/)
 }
})
test('4-bit ripple adder matches integer addition for all 512 combinations',()=>{
 const built=buildCircuit(design('ripple_adder_4bit'))
 assert.equal(built.rows.length,512)
 for(const row of built.rows){let a=0,b=0,s=0;for(let i=0;i<4;i++){a+=row[i*2]<<i;b+=row[i*2+1]<<i;s+=row[9+i]<<i}assert.equal(s+(row[13]<<4),a+b+row[8])}
})
test('Custom circuits reject unknown nets and feedback',()=>{
 assert.throws(()=>buildCircuit({inputs:['A'],gates:[{id:'x',op:'not',from:['x']}],outputs:[{name:'Y',from:'x'}]}),/dependency order/)
})
test('Coding projects refuse accidental overwrite and write actual source files',async()=>{
 const root=mkdtempSync(join(tmpdir(),'jarvis-code-'))
 try{
   const server=pcServer(async()=>({approved:true}),root),tool=server.tools.find((t)=>t.name==='coding_project')
   await tool.handler({files:[{path:'hello/main.c',content:'#include <stdio.h>\nint main(void){puts("Hello");return 0;}'}],overwrite:false})
   assert.match(readFileSync(join(root,'projects','hello','main.c'),'utf8'),/puts/)
   await assert.rejects(tool.handler({files:[{path:'hello/main.c',content:'changed'}],overwrite:false}),/already exists/)
 }finally{rmSync(root,{recursive:true,force:true})}
})
test('Logisim tool saves both the circuit and complete reference table',async()=>{
 const root=mkdtempSync(join(tmpdir(),'jarvis-circ-'))
 try{
   const tool=pcServer(async()=>({approved:true}),root).tools.find((t)=>t.name==='logisim_project')
   await tool.handler({path:'half.circ',template:'half_adder',overwrite:false})
   assert.match(readFileSync(join(root,'projects','half.circ'),'utf8'),/AND Gate/)
   assert.equal(readFileSync(join(root,'projects','half_truth_table.csv'),'utf8').split('\n').length,5)
 }finally{rmSync(root,{recursive:true,force:true})}
})
