import test from "node:test"
import assert from "node:assert/strict"
import {commandHold,MAX_COMMAND_HOLD_MS} from "../src/lib/voiceEndpoint.ts"

test("unfinished browse requests and partial names are held",()=>{
 for(const input of ["Can you please open","Can you please open Instagram and search Mr.","Open Instagram and search mr","No, could you please instead open","Could you look up","Can you open the link in","Open YouTube and"]){
  assert.ok(commandHold(input)>=2000,input)
  assert.ok(commandHold(input)<MAX_COMMAND_HOLD_MS,input)
 }
})
test("full voice commands and explicit stop remain responsive",()=>{
 assert.ok(commandHold("Can you open Instagram and search Mrwhosetheboss?")<600)
 assert.ok(commandHold("Open Instagram please")<600)
 assert.equal(commandHold("Stop!"),0)
})