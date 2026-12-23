// Only fixed AWS HTTPS endpoints receive the bearer credential.
export const modelIdPattern = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,255}$/
const regionPattern = /^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/
export function bedrockUrl(profile, defaultRegion='us-east-1') {
  const region = profile?.region || defaultRegion
  if (typeof region !== 'string' || !regionPattern.test(region)) throw new Error('Enter a valid AWS region in Manage models.')
  const route = profile?.route || 'runtime'
  if (route === 'runtime') return 'https://bedrock-runtime.'+region+'.amazonaws.com/openai/v1/chat/completions'
  if (route === 'mantle' || route === 'mantle-openai') return 'https://bedrock-mantle.'+region+'.api.aws'+(route==='mantle-openai'?'/openai':'')+'/v1/chat/completions'
  if (route === 'runtime-claude') return 'https://bedrock-runtime.'+region+'.amazonaws.com/anthropic/v1/messages'
  if (route === 'mantle-claude') return 'https://bedrock-mantle.'+region+'.api.aws/anthropic/v1/messages'
  throw new Error('Choose a supported Bedrock endpoint in Manage models.')
}
export async function bedrockRequest({request=fetch,profile,config,payload,signal}) {
  if (!config.apiKey) throw new Error('Launch with Start-Jarvis-Bedrock.ps1 and enter your AWS key in its hidden prompt.')
  if (typeof profile?.id !== 'string' || !modelIdPattern.test(profile.id)) throw new Error('Add and choose a Bedrock model in Manage models.')
  const claude=claudeRoute(profile); const normalized=claude?nativePayload(payload):payload;
  const res=await request(bedrockUrl(profile,config.region),{method:'POST',redirect:'error',
    signal:AbortSignal.any([signal,AbortSignal.timeout(90000)]),
    headers:{...(claude?{'x-api-key':config.apiKey,'anthropic-version':'2023-06-01'}:{authorization:'Bearer '+config.apiKey}),'content-type':'application/json'},
    body:JSON.stringify({...normalized,model:profile.id})})
  if(!res.ok){
    const detail = res.status === 400 ? await bedrockRejectionDetail(res) : ''
    if (res.status !== 400) await res.body?.cancel().catch(()=>{})
    if (detail) throw new Error(detail)
    throw new Error(({400:'Bedrock rejected this model or request. Check model ID, endpoint, and tool support.',401:'Bedrock key is invalid or expired.',403:'Bedrock denied access to this model. Check region, model access and AWS plan.',404:'Model not found at this Bedrock endpoint. Check the exact model ID and endpoint.',429:'Bedrock throttled this request. Wait briefly or choose another permitted model.'})[res.status] || 'Bedrock request failed (HTTP '+res.status+'). Try again.')
  }
  return res
}

// AWS's body is untrusted and may include input. Inspect a bounded prefix,
// then return a fixed explanation only; never print or rethrow the body.
async function bedrockRejectionDetail(response) {
  if (!response.body) return ''
  const reader=response.body.getReader(), decoder=new TextDecoder()
  let bytes=0, snippet=''
  try {
    while (bytes < 4096) {
      const {value,done}=await reader.read()
      if (done) break
      bytes+=value.length
      snippet+=decoder.decode(value.subarray(0,Math.min(value.length,4096-(bytes-value.length))),{stream:true})
    }
  } catch {} finally { await reader.cancel().catch(()=>{});reader.releaseLock() }
  const reason=snippet.toLowerCase()
  if (/\bbedrock\b/.test(reason) && /\bnot\b.{0,45}\b(?:allowed|permitted|supported|available|authorized)\b.{0,90}\baccount\b.{0,45}\btype\b/s.test(reason)) return 'AWS does not allow Bedrock inference for this account type. Use a Bedrock-eligible account or ask AWS about enabling access. Local Jarvis commands still work.'
  if (/quota|credit|free plan|billing|payment|spend|subscription/.test(reason)) return 'Bedrock rejected this request because of the AWS plan, credits, or a usage limit. Check the account and region in AWS before changing Jarvis settings.'
  if (/operation not allowed|not authorized|not entitled|permission|access denied|access to this model/.test(reason)) return 'Bedrock did not allow this operation on the current AWS account or region. Check access in the AWS console.'
  if (/not supported on this route|not supported in this region|model identifier|model not found|model id|legacy model|on-demand throughput|unsupported model|model .*not available/.test(reason)) return 'Bedrock rejected the model for this endpoint or region. Check the selected model and route in Manage Models.'
  if (/tool|function|schema/.test(reason)) return 'Bedrock rejected the tool configuration for this request. Try another model that supports Jarvis tools.'
  if (/max_completion_tokens|max_tokens|context length|token count|parameter|messages|payload/.test(reason)) return 'Bedrock rejected the request format or size. Try a shorter task or a different Bedrock model.'
  return ''
}

export function claudeRoute(profile){return ['runtime-claude','mantle-claude'].includes(profile?.route)}
function blocks(content){
  if(typeof content==='string') return content?[{type:'text',text:content}]:[]
  if(!Array.isArray(content)) return []
  return content.flatMap(x=>{
    if(x.type==='text')return x.text?[{type:'text',text:x.text}]:[]
    if(x.type==='image_url'){
      const b=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(x.image_url?.url||'')
      if(b)return [{type:'image',source:{type:'base64',media_type:b[1],data:b[2]}}]
    }
    return []
  })
}
export function nativePayload(payload){
  const messages=[], system=[];
  for(const m of payload.messages){
    if(m.role==='system'){system.push(m.content);continue}
    const role=m.role==='assistant'?'assistant':'user';
    const content=m._bedrockBlocks??(m.role==='tool'?[{type:'tool_result',tool_use_id:m.tool_call_id,content:m.content}]:[
      ...blocks(m.content),...(m.tool_calls??[]).map(x=>({type:'tool_use',id:x.id,name:x.function.name,input:JSON.parse(x.function.arguments||'{}')}))
    ]);
    if(!content.length)continue;
    if(messages.at(-1)?.role===role)messages.at(-1).content.push(...content);else messages.push({role,content:[...content]});
  }
  return {max_tokens:payload.max_completion_tokens??2048,stream:!!payload.stream,system:system.join('\n'),messages,
    ...(payload.tools?.length?{tools:payload.tools.map(t=>({name:t.function.name,description:t.function.description,input_schema:t.function.parameters}))}:{})};
}
export async function* claudeChunks(events){
  const active=new Map(),finished=[];let stop=null;
  try{for await(const e of events){
    if(e.type==='error'){yield {error:true};return;}
    if(e.type==='content_block_start'){
      const b={...e.content_block};active.set(e.index,b);
      if(b.type==='tool_use')yield {choices:[{delta:{tool_calls:[{index:e.index,id:b.id,function:{name:b.name}}]}}]};
      if(b.type==='text'&&b.text)yield {choices:[{delta:{content:b.text}}]};
    }else if(e.type==='content_block_delta'){
      const b=active.get(e.index),d=e.delta;if(!b)continue;
      if(d.type==='text_delta'){b.text=(b.text||'')+d.text;yield {choices:[{delta:{content:d.text}}]};}
      if(d.type==='input_json_delta'){b.json=(b.json||'')+d.partial_json;yield {choices:[{delta:{tool_calls:[{index:e.index,function:{arguments:d.partial_json}}]}}]};}
      if(d.type==='thinking_delta')b.thinking=(b.thinking||'')+d.thinking;
      if(d.type==='signature_delta')b.signature=(b.signature||'')+d.signature;
    }else if(e.type==='content_block_stop'){
      const b=active.get(e.index);if(!b)continue;
      if(b.type==='tool_use'&&b.json){b.input=JSON.parse(b.json);delete b.json;}
      if(['text','tool_use','thinking','redacted_thinking'].includes(b.type))finished[e.index]=b;
    }else if(e.type==='message_delta'){stop=e.delta?.stop_reason||stop;}
    else if(e.type==='message_stop'){yield {nativeBlocks:finished.filter(Boolean),choices:[{delta:{},finish_reason:stop==='tool_use'?'tool_calls':stop==='max_tokens'?'length':stop==='refusal'?'refusal':'stop'}]};return;}
  }}catch {yield {error:true};}
}
