import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findPublicInstagram, googleSearch, instagramFromYoutube, publicGoogle, publicInstagram } from '../bridge/public-social.mjs'
import { publicBrowserRequest } from '../bridge/quick-actions.mjs'
import { browserTools } from '../bridge/browser-tools.mjs'
import { query } from '../bridge/groq.mjs'
import { createSdkMcpServer } from '../bridge/mcp-tools.mjs'

const profile='https://www.instagram.com/creator.with.different.handle/'
const fixture=(target=profile)=>'<script>var ytInitialData='+JSON.stringify({
 metadata:{channelMetadataRenderer:{title:'Example Creator',vanityChannelUrl:'https://www.youtube.com/@examplecreator'}},
 contents:{primary:{channelExternalLinkViewModel:{title:{content:'Instagram'},link:{commandRuns:[
  {onTap:{innertubeCommand:{urlEndpoint:{url:'https://www.youtube.com/redirect?q='+encodeURIComponent(target)}}}}
 ]}}}}
})+';</script>'
const get=async(url)=>({url,type:'text/html',text:fixture()})
const open=make=>async (op)=>{make.push(op);return {mode:'regular-browser',verified:true,tab:'native:44'}}

test('public routine URLs exclude auth, private routes, credential fields, unsafe parameters and impersonating hosts',()=>{
 for(const url of ['https://www.instagram.com/','https://instagram.com/public.name/','https://www.google.com/','https://www.google.com/search?q=local+time']){
  assert.ok(publicInstagram(url)||publicGoogle(url),url)
 }
 for(const url of ['https://www.instagram.com/accounts/login/','https://www.instagram.com/direct/','https://www.instagram.com/challenge/','https://www.instagram.com/stories/','https://www.instagram.com/p/123','https://www.instagram.com/privacy/','https://www.instagram.com/go?url=https://evil.test/','https://www.instagram.com.evil.test/public.name','http://instagram.com/public.name','https://www.google.com/url?q=https://evil.test/','https://www.google.com/search?q=news&q=other','https://accounts.google.com/']){
  assert.equal(publicInstagram(url)||publicGoogle(url),false,url)
 }
 assert.equal(googleSearch('x & y'),'https://www.google.com/search?q=x+%26+y')
})
test('checks exact public publisher identity and follows only an official Instagram profile link, never the redirect',async()=>{
 assert.deepEqual(instagramFromYoutube(fixture(),'Example Creator'),{url:profile,channel:'Example Creator'})
 assert.equal(instagramFromYoutube(fixture(),'Someone Else'),null)
 assert.equal(instagramFromYoutube(fixture('https://www.instagram.com.evil.test/creator'),'Example Creator'),null)
 assert.equal(instagramFromYoutube(fixture('https://www.instagram.com/accounts/login/'),'Example Creator'),null)
 const found=await findPublicInstagram('Example Creator',{get})
 assert.deepEqual(found,{status:'profile',url:profile,proof:'creator_link',channel:'Example Creator'})
 assert.equal((await findPublicInstagram('mr',{get})).status,'need_name')
 const result=await findPublicInstagram('Unverified Creator',{get})
 assert.equal(result.status,'search')
 assert.equal(new URL(result.url).searchParams.get('q'),'site:instagram.com Unverified Creator')
})
test('safe browser routes use the normal helper and no repeat prompts',async()=>{
 const actions=[]
 const [browser]=browserTools(async()=>{throw Error('unexpected approval')},'.',async()=>()=>{},open(actions),undefined,text=>findPublicInstagram(text,{get}))
 await browser.handler({action:'search_google',text:'thinnest tech'})
 await browser.handler({action:'find_instagram',text:'Example Creator'})
 await browser.handler({action:'open',url:'https://www.instagram.com/'})
 assert.deepEqual(actions,[
  {action:'open',url:'https://www.google.com/search?q=thinnest+tech'},
  {action:'open',url:profile},
  {action:'open',url:'https://www.instagram.com/'},
 ])
 await assert.rejects(browser.handler({action:'open',url:'https://www.instagram.com/accounts/login/'}),/unexpected approval/)
})
test('direct command parses Google and basic Instagram and distinguishes a named YouTube creator from a video',()=>{
 assert.deepEqual(publicBrowserRequest('Can you please open Instagram and search Mr.'),{action:'find_instagram',text:'Mr'})
 assert.deepEqual(publicBrowserRequest('Search Google for quiet keyboards'),{action:'search_google',text:'quiet keyboards'})
 assert.deepEqual(publicBrowserRequest('Open Airrack on YouTube'),{action:'open',url:'https://www.youtube.com/@Airrack'})
 assert.equal(publicBrowserRequest('Open the newest Airrack video on YouTube'),null)
})
test('explicit Instagram search calls the regular browser exactly once without Bedrock or a login prompt',async()=>{
 const actions=[]
 const [browser]=browserTools(async()=>{throw Error('unexpected approval')},'.',async()=>()=>{},open(actions),undefined,text=>findPublicInstagram(text,{get}))
 const server=createSdkMcpServer({name:'jarvis_pc',tools:[browser]})
 async function* prompt(){yield {message:{content:'Can you please open Instagram and search Example Creator'}}}
 let modelCalls=0, done
 const session=query({prompt:prompt(),options:{mcpServers:{jarvis_pc:server}}},{
  config:{bedrock:true},fetch:async()=>{modelCalls++;throw Error('Unexpected Bedrock call')}
 })
 for await(const event of session)if(event.type==='result')done=event.result
 assert.equal(modelCalls,0)
 assert.deepEqual(actions,[{action:'open',url:profile}])
 assert.match(done,/Opened the Instagram profile linked by Example Creator/)
})