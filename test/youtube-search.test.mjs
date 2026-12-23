import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findYoutubeVideo, parseYoutubeResults, pickYoutubeVideo } from '../bridge/youtube-search.mjs'
import { youtubeRequest } from '../bridge/quick-actions.mjs'
import { browserTools } from '../bridge/browser-tools.mjs'
import { query } from '../bridge/groq.mjs'
import { createSdkMcpServer } from '../bridge/mcp-tools.mjs'

const oldId='nmY2kgWYwyQ', newId='VTLnDqjfRZQ'
const described="I want you to open Mr Who's the Boss's recent Thinnest tech video."
const spoken="Hello Jarvis, can you please open Mr Who's the Boss on YouTube and find his latest video on Thinnest Tech?"
const card=(videoId,title,published,channel,link='/watch?v='+videoId)=>({videoRenderer:{
 videoId,title:{runs:[{text:title}]},publishedTimeText:{simpleText:published},ownerText:{runs:[{text:channel}]},
 navigationEndpoint:{watchEndpoint:{videoId},commandMetadata:{webCommandMetadata:{url:link}}}
}})
const standard=()=>[
 card(oldId,'I bought the THINNEST Tech in the world.','4 yr ago','Mrwhosetheboss'),
 card(newId,'I spent $12,000 on the THINNEST Tech','3 mo ago','Mrwhosetheboss'),
 card('abcdefghijk','THINNEST Tech: new review','1 day ago','Another channel'),
 card('12345678901','THINNEST Tech','1 sec ago','Mrwhosetheboss','https://untrusted.example/watch?v=12345678901'),
]
const fixture=(items)=>'<script>var ytInitialData = '+JSON.stringify({contents:{twoColumnSearchResultsRenderer:{primaryContents:{sectionListRenderer:{contents:[{itemSectionRenderer:{contents:items}}]}}}}})+';</script>'
const get=async (url)=>({url,type:'text/html',text:fixture(standard())})
test('parses organic YouTube results, rejects external links, handles abbreviated actual upload ages and dictated channel', async()=>{
 const hits=parseYoutubeResults(fixture(standard()))
 assert.equal(hits.length,3)
 const result=await findYoutubeVideo({query:'thinnest tech',channel:"Mr Who's the Boss",latest:true},get)
 assert.equal(result.status,'match')
 assert.equal(result.video.url,'https://www.youtube.com/watch?v='+newId)
})
test('does not choose between ambiguous results or open an unverified match',()=>{
 const hits=parseYoutubeResults(fixture(standard()))
 assert.equal(pickYoutubeVideo(hits,{query:'thinnest tech',channel:'Mrwhosetheboss'}).status,'ambiguous')
 assert.equal(pickYoutubeVideo(hits,{query:'unrelated',channel:'Mrwhosetheboss'}).status,'no_match')
})
test('common voice phrasing chooses the direct route while local files and existing links do not',()=>{
 assert.deepEqual(youtubeRequest(spoken),{action:'find_youtube',text:'Thinnest Tech',channel:"Mr Who's the Boss",latest:true,play:false})
 assert.deepEqual(youtubeRequest(described),{action:'find_youtube',text:'Thinnest tech',channel:"Mr Who's the Boss",latest:true,play:false})
 assert.deepEqual(youtubeRequest('Play Electric Feeling by MGMT on YouTube'),{action:'find_youtube',text:'Electric Feeling',channel:'MGMT',latest:false,play:true})
 assert.equal(youtubeRequest('open my most recent video'),null)
 assert.equal(youtubeRequest('open https://www.youtube.com/watch?v=VTLnDqjfRZQ'),null)
})
test('explicit voice request searches and opens the verified video without requests to Bedrock or extra approvals', async()=>{
 const operations=[]
 const [browser]=browserTools(async()=>{throw Error('unexpected approval')},'.',async()=>()=>{},async args=>{
  operations.push(args);return {tab:'native:45',verified:true,reused:true}
 },request=>findYoutubeVideo(request,get))
 const server=createSdkMcpServer({name:'jarvis_pc',tools:[browser]})
 async function* prompt(){yield {message:{content:spoken}}}
 let modelCalls=0
 const session=query({prompt:prompt(),options:{mcpServers:{jarvis_pc:server}}},{
  config:{bedrock:true},fetch:async()=>{modelCalls++;throw Error('Unexpected Bedrock call')}
 })
 let done
 for await(const event of session)if(event.type==='result')done=event.result
 assert.equal(modelCalls,0)
 assert.deepEqual(operations,[{action:'open',url:'https://www.youtube.com/watch?v='+newId}])
 assert.match(done,/Opened .*12,000/)
})
test('ambiguous results do not navigate and play is only attempted after a verified open',async()=>{
 const actions=[]
 const finder=q=>findYoutubeVideo(q,get)
 const [browser]=browserTools(async()=>{},'.',async()=>()=>{},async op=>{
  actions.push(op)
  return op.action==='open'?{tab:'native:45',verified:true}:{playing:true}
 },finder)
 let r=await browser.handler({action:'find_youtube',text:'thinnest tech',channel:'Mrwhosetheboss'})
 assert.equal(JSON.parse(r.content[0].text).status,'ambiguous')
 assert.deepEqual(actions,[])
 r=await browser.handler({action:'find_youtube',text:'thinnest tech',channel:'Mrwhosetheboss',latest:true,play:true})
 assert.equal(JSON.parse(r.content[0].text).playing,true)
 assert.deepEqual(actions.map(x=>x.action),['open','play'])
})
test('a YouTube creator mentioned while requesting another destination does not trigger video lookup',()=>{
 assert.equal(youtubeRequest('Open the public X profile of the YouTube creator Mrwhosetheboss in my regular browser.'),null)
 assert.equal(youtubeRequest("Open Mrwhosetheboss's recent video on Instagram."),null)
 assert.equal(youtubeRequest('Open the YouTube creator Mrwhosetheboss on Snapchat.'),null)
 assert.equal(youtubeRequest('Open the YouTube video Thinnest Tech').text,'Thinnest Tech')
 assert.equal(youtubeRequest('Play Electric Feeling by MGMT on YouTube').play,true)
})