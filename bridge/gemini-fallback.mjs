// Gemini backup is text-only and never receives saved memory, screen captures or tool results.
// Separate credential/destination; no redirect or automatic replays.
export async function* geminiTextBackup({request=fetch,config={},text,signal}) {
  const model=config.model||'gemini-3.5-flash-lite'
  if(!/^gemini-[a-zA-Z0-9.\-]+$/.test(model)||!config.apiKey)throw new Error('Gemini backup is not configured.')
  const response=await request('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
    method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),
    headers:{'x-goog-api-key':config.apiKey,'content-type':'application/json'},
    body:JSON.stringify({systemInstruction:{parts:[{text:'You are Jarvis running in text-only backup mode. Give useful concise replies. You cannot perform device actions or access files, email, or the browser. Never claim such actions succeeded.'}]},contents:[{role:'user',parts:[{text:String(text).slice(0,12000)}]}],generationConfig:{maxOutputTokens:2048}})
  })
  if(!response.ok){await response.body?.cancel().catch(()=>{});throw new Error('Gemini backup unavailable (HTTP '+response.status+'). Check Free Tier eligibility, quota and the saved Gemini key.')}
  const data=await response.json(), candidate=data.candidates?.[0]
  const answer=(candidate?.content?.parts??[]).filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('')
  if(!answer||!['STOP','MAX_TOKENS'].includes(candidate?.finishReason))throw new Error('Gemini backup returned no complete text answer.')
  yield {choices:[{delta:{content:answer},finish_reason:candidate.finishReason==='STOP'?'stop':'length'}]}
}
