import { test } from 'node:test'
import assert from 'node:assert/strict'
import { modelDrag, HOME_ROTATION } from '../src/lib/modelDrag.mjs'
const home={...HOME_ROTATION,drag:null}
const step=(s,kind,id,x,y,latched=false)=>modelDrag(s,{kind,id,x,y,latched})
test('gesture drag latches from the live pointer before rotating and releases',()=>{
 const first=step(home,'down',9000,100,100,true)
 const anchored=step(first,'move',9000,124,114,true)
 assert.equal(anchored.yaw,home.yaw)
 assert.equal(anchored.pitch,home.pitch)
 const moved=step(anchored,'move',9000,164,84,true)
 assert.ok(moved.yaw>home.yaw)
 assert.ok(moved.pitch<home.pitch)
 const released=step(moved,'end',9000,164,84,true)
 assert.equal(released.drag,null)
 assert.strictEqual(step(released,'move',9000,180,100,true),released)
})
test('second pointer is ignored and losing a hand does not fling the model',()=>{
 const s=step(step(home,'down',9001,80,80,true),'move',9001,100,100,true)
 assert.strictEqual(step(s,'down',9000,180,180,true),s)
 assert.strictEqual(step(s,'move',9000,200,200,true),s)
 const jumped=step(s,'move',9001,400,400,true)
 assert.equal(jumped.yaw,s.yaw); assert.equal(jumped.pitch,s.pitch)
 assert.equal(step(jumped,'end',9001,400,400,true).drag,null)
})
test('mouse dragging rotates immediately and pitch is bounded and resettable',()=>{
 const s=step(step(home,'down',5,100,100),'move',5,580,890)
 assert.notEqual(s.yaw,home.yaw)
 assert.ok(s.pitch<Math.PI/2)
 assert.deepEqual(step(s,'reset',-1,0,0),home)
})
