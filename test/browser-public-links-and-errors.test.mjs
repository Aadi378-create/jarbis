import assert from 'node:assert/strict'
import {test} from 'node:test'
import {browserTools} from '../bridge/browser-tools.mjs'
import {publicSnapchat,publicXProfile} from '../bridge/public-social.mjs'
import {publicBrowserError} from '../bridge/browser-errors.mjs'
import {publicBrowserRequest} from '../bridge/quick-actions.mjs'
import {createSdkMcpServer} from '../bridge/mcp-tools.mjs'
import {query} from '../bridge/groq.mjs'

test('only the HTTPS Snapchat home and canonical public X profiles receive routine classification',()=>{
 for(const url of ['https://www.snapchat.com/','https://snapchat.com/'])assert.ok(publicSnapchat(url))
 for(const url of ['http://snapchat.com/','https://accounts.snapchat.com/','https://web.snapchat.com/','https://www.snapchat.com/login','https://www.snapchat.com/?redirect=https://example.com'])assert.equal(publicSnapchat(url),false,url)
 for(const url of ['https://x.com/LinusTech','https://x.com/Example_Name/'])assert.ok(publicXProfile(url),url)
 for(const url of ['https://x.com/home','https://x.com/messages','https://x.com/settings','https://x.com/login','https://x.com/account','https://x.com/account_analytics','https://x.com/direct_messages','https://x.com/intent','https://x.com/compose/post','https://x.com/i/web/status/9','https://x.com/xtra?redirect=https://example.com','https://x.com/xtra#anything','https://x.com.evil.example/LinusTech','https://twitter.com/LinusTech'])assert.equal(publicXProfile(url),false,url)
})
test('explicit public Snapchat and X are routed to one regular browser call without approvals', async()=>{
 const seen=[]
 const [browser]=browserTools(async()=>{throw Error('Approval required')},'.',async()=>()=>{},async op=>{seen.push(op);return {mode:'regular-browser',verified:true}})
 await browser.handler(publicBrowserRequest('Open Snapchat'))
 await browser.handler(publicBrowserRequest('Open @LinusTech on X'))
 assert.deepEqual(seen,[{action:'open',url:'https://www.snapchat.com/'},{action:'open',url:'https://x.com/LinusTech'}])
 await assert.rejects(browser.handler({action:'open',url:'https://x.com/messages'}),/Approval required/)
})
test('safe diagnostic allowlist distinguishes stages and never echoes arbitrary errors',()=>{
 assert.equal(publicBrowserError(new Error('The public YouTube search request failed.')).code,'youtube-lookup')
 assert.equal(publicBrowserError(new Error('Windows could not focus the browser. No URL was entered.')).code,'browser-focus')
 assert.equal(publicBrowserError(new Error('https://private.example/temporary-key?secret=neverecho')),null)
})
test('spoken YouTube failure preserves safe focus diagnosis, never retries or spills raw unknown exceptions',async()=>{
 for(const [message,expected] of [
  ['Windows could not focus the browser. No URL was entered.',/focus your browser/],
  ['an unexpected secret=do-not-echo',/couldn.t finish the YouTube search/],
 ]){
  let attempts=0
  const helper=async()=>{attempts++;throw new Error(message)}
  const [browser]=browserTools(async()=>{},'.',async()=>()=>{},helper,async()=>({status:'match',video:{url:'https://www.youtube.com/watch?v=VTLnDqjfRZQ'}}))
  const server=createSdkMcpServer({name:'jarvis_pc',tools:[browser]})
  async function* prompt(){yield {message:{content:"I want you to open Mr Who's the Boss's recent Thinnest tech video."}}}
  const session=query({prompt:prompt(),options:{mcpServers:{jarvis_pc:server}}},{config:{bedrock:true}})
  let result
  for await(const e of session)if(e.type==='result')result=e.result
  assert.match(result,expected);assert.doesNotMatch(result,/secret|do-not-echo/)
  assert.equal(attempts,1)
 }
})