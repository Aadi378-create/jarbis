import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bedrockRequest } from '../bridge/bedrock-http.mjs'
const profile={id:'moonshotai.kimi-k2.5',region:'ap-southeast-2',route:'mantle'}
function attempt(request) {
  return bedrockRequest({request,profile,config:{apiKey:'test-only-not-a-real-secret'},
    payload:{messages:[{role:'user',content:'Study question'}],stream:true},signal:new AbortController().signal})
}
test('AWS account-type restrictions do not look like an invalid Jarvis key',async()=>{
  await assert.rejects(attempt(async()=>new Response(JSON.stringify({error:{message:'Access to Amazon Bedrock is not allowed for this account type. Embedded prompt: NEVER_SURFACE_123'}}),{status:400})),error=>{
    assert.match(error.message,/does not allow Bedrock inference for this account type/);
    assert.match(error.message,/Local Jarvis commands still work/);
    assert.doesNotMatch(error.message,/NEVER_SURFACE_123/);
    return true
  })
})
test('Bedrock credentials only reach the fixed documented HTTPS endpoint',async()=>{
  await attempt(async(url,options)=>{
    assert.equal(url,'https://bedrock-mantle.ap-southeast-2.api.aws/v1/chat/completions')
    assert.equal(options.redirect,'error')
    assert.equal(options.headers.authorization,'Bearer test-only-not-a-real-secret')
    assert.equal(JSON.parse(options.body).model,profile.id)
    return new Response('ok')
  })
})
test('An unknown AWS rejection never surfaces provider response text',async()=>{
  await assert.rejects(attempt(async()=>new Response('unknown marker SECRET_PROMPT_7',{status:400})),error=>{
    assert.match(error.message,/Bedrock rejected this model or request/)
    assert.doesNotMatch(error.message,/SECRET_PROMPT_7/)
    return true
  })
})
