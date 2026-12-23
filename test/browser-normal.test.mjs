import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browserTools } from '../bridge/browser-tools.mjs'

function use(){
 const events=[]
 const check=kind=>async()=>{events.push(kind);return()=>events.push('active')}
 const helper=async args=>{events.push(args);return {mode:'regular-browser',verified:true,tab:'native:345',reused:true}}
 const [browser]=browserTools(check('approval'),'.',check('routine'),helper)
 return { browser, events }
}
test('public YouTube opens in the regular browser without repeat prompts', async()=>{
 const {browser,events}=use()
 const r=await browser.handler({action:'open',url:'https://www.youtube.com/'})
 assert.deepEqual(events,['routine','active',{action:'open',url:'https://www.youtube.com/'}])
 assert.deepEqual(JSON.parse(r.content[0].text),{mode:'regular-browser',verified:true,tab:'native:345',reused:true})
})
test('general browser destination goes through approval and never falls back to isolated windows', async()=>{
 const {browser,events}=use()
 await browser.handler({action:'open',url:'https://example.com'})
 assert.deepEqual(events,['approval','active',{action:'open',url:'https://example.com/'}])
 await assert.rejects(browser.handler({action:'open',url:'file:///C:/Windows/System32/cmd.exe'}), /HTTP or HTTPS/)
})
test('native tab limits commands to public YouTube operations', async()=>{
 const {browser,events}=use()
 await browser.handler({action:'open_video',tab:'native:345',text:'The exact video title'})
 assert.deepEqual(events,['approval','active',{action:'open_video',tab:'345',label:'The exact video title'}])
 await assert.rejects(browser.handler({action:'type',tab:'native:345',text:'not allowed'}),/navigation and the public YouTube/)
})