import { setTimeout as sleep } from 'node:timers/promises'

const cooldowns=new Map()
export function retryDelay(header,attempt,now=Date.now()) {
  if(header) {
    const seconds=Number(header)
    const delay=Number.isFinite(seconds)?seconds*1000:Date.parse(header)-now
    if(Number.isFinite(delay)&&delay>=0)return delay
  }
  return Math.min(30000,1000*2**attempt)
}
// Retry inference only; callers execute tools after a complete model round.
export async function* retryGroqStream({request,options,parse,key,signal,onRetry=()=>{},wait=(ms,signal)=>sleep(ms,undefined,{signal}),now=Date.now,fastFallback=false}) {
  let waited=0
  async function pause(delay,attempt) {
    if(waited+delay>300000)throw new Error('Groq cooldown exceeds the five-minute automatic retry budget. Try again later; no extra request was sent.')
    waited+=delay
    const until=now()+delay
    const announce=()=>onRetry({attempt,seconds:Math.max(0,Math.ceil((until-now())/1000))})
    announce();const timer=setInterval(announce,1000)
    try {await wait(delay,signal)}finally{clearInterval(timer)}
  }
  const existing=cooldowns.get(key)||0
  if(existing>now()) {
    if(fastFallback)throw Object.assign(new Error('Groq cooldown is active.'),{fallback:true})
    await pause(existing-now(),1)
  }
  for(let attempt=0;attempt<4;attempt++) {
    signal.throwIfAborted()
    const timeout=new AbortController(),timer=setTimeout(()=>timeout.abort(),45000)
    let emitted=false,response,delay
    try {
      response=await request('https://api.groq.com/openai/v1/chat/completions',{...options,signal:AbortSignal.any([signal,timeout.signal])})
      if(!response.ok) {
        const retryable=[408,429,500,502,503,504].includes(response.status)
        if(!retryable)throw Object.assign(new Error(response.status===401?'Groq rejected the API key. Open Groq-Setup.exe to replace it.':'Groq request failed (HTTP '+response.status+').'),{permanent:true})
        delay=retryDelay(response.headers?.get('retry-after'),attempt)
        if(response.status===429) {if(!response.headers?.get('retry-after'))delay=60000;cooldowns.set(key,now()+delay)}
        throw new Error('Groq is temporarily unavailable (HTTP '+response.status+').')
      }
      let complete=false
      for await(const chunk of parse(response.body)) {
        if(chunk.error)throw new Error('Groq reported a streaming error.')
        const choice=chunk.choices?.[0]
        if(choice?.delta?.content||choice?.delta?.tool_calls?.length)emitted=true
        if(choice?.finish_reason)complete=true
        yield chunk
      }
      if(!complete)throw new Error('Groq connection ended before the answer was complete.')
      onRetry(null);return
    } catch(error) {
      signal.throwIfAborted()
      if(fastFallback&&!emitted&&!error.permanent) {
        await response?.body?.cancel().catch(()=>{})
        throw Object.assign(new Error('Groq temporarily unavailable.'),{fallback:true})
      }
      if(error.permanent||emitted||attempt===3)throw new Error(error.message+(emitted?' Automatic retry stopped after a partial response to avoid duplicates.':error.permanent?'':' Automatic retries exhausted.'))
      clearTimeout(timer)
      await response?.body?.cancel().catch(()=>{})
      await pause(delay??retryDelay(null,attempt),attempt+1)
    } finally {clearTimeout(timer)}
  }
}
