import WebSocket from 'ws'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findYoutubeVideo } from './youtube-search.mjs'
import { findPublicInstagram, googleSearch, publicGoogle, publicInstagram, publicSnapchat, publicXProfile } from './public-social.mjs'

const nativeId = /^native:(\d+)$/
export async function nativeBrowser(request, launch=spawn){
 const helper=fileURLToPath(new URL('../JarvisBrowser.exe',import.meta.url))
 return await new Promise((resolve,reject)=>{
  const child=launch(helper,[],{windowsHide:true,shell:false,stdio:['pipe','pipe','ignore']})
  let output='';
  const timer=setTimeout(()=>{child.kill();reject(new Error('The regular browser did not respond. No alternate browser was opened.'))},12000)
  child.stdout.on('data',d=>{output+=d.toString();if(output.length>40000){child.kill();reject(new Error('Browser result was too large.'))}})
  child.stdin.on('error',()=>{})
  child.once('error',()=>{clearTimeout(timer);reject(new Error('The normal-browser helper is unavailable.'))})
  child.once('close',code=>{
   clearTimeout(timer)
   let result;try{result=JSON.parse(output)}catch{reject(new Error('The regular browser did not return a result.'));return}
   if(code!==0||result.error)reject(new Error(result.error||'Regular browser action failed.'))
   else resolve(result.tab?{...result,tab:'native:'+result.tab}:result)
  })
  child.stdin.end(JSON.stringify(request))
 })
}
import { z } from 'zod'
import { tool } from './mcp-tools.mjs'

export function browserUrl(value){const url=new URL(value);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new Error('Use an HTTP or HTTPS URL without embedded credentials.');return url.href}
export function publicYoutube(value){
 try {
  const u=new URL(value)
  if(u.protocol!=='https:' || !['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname) || u.port || u.username || u.password || u.hash) return false
  if(u.pathname==='/watch') return /^[A-Za-z0-9_-]{11}$/.test(u.searchParams.get('v')??'') && [...u.searchParams.keys()].join()==='v'
  if(u.pathname==='/results') return Boolean(u.searchParams.get('search_query')?.trim()) && [...u.searchParams.keys()].join()==='search_query'
  return !u.search && (u.pathname==='/' || /^\/@[A-Za-z0-9_.-]+(?:\/(?:videos|shorts))?\/?$/.test(u.pathname))
 } catch {return false}
}
const endpoint='http://127.0.0.1:9223'
let starting
async function browser(workspace){
  if(starting)return starting
  starting=(async()=>{
    const marker=join(workspace,'browser-instance.json')
    try{
      const status=await fetch(endpoint+'/json/version',{signal:AbortSignal.timeout(800)}).then((r)=>r.json())
      let saved;try{saved=JSON.parse(readFileSync(marker,'utf8'))}catch{}
      if(saved?.webSocketDebuggerUrl!==status.webSocketDebuggerUrl)throw new Error('Port 9223 is in use by another browser. Close that browser or restart the PC.')
      return
    }catch(error){if(error.message.includes('Port 9223'))throw error}
    const exe=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync)
    if(!exe)throw new Error('Install Microsoft Edge or Chrome first.')
    const child=spawn(exe,['--remote-debugging-port=9223','--remote-debugging-address=127.0.0.1','--user-data-dir='+join(workspace,'browser-profile'),'--no-first-run','about:blank'],{detached:true,stdio:'ignore',windowsHide:false,shell:false})
    let launchError;child.once('error',(error)=>{launchError=error});child.unref()
    for(let i=0;i<40;i++){
      if(launchError)throw launchError
      try{
        const status=await fetch(endpoint+'/json/version',{signal:AbortSignal.timeout(500)}).then((r)=>r.json())
        writeFileSync(marker,JSON.stringify({webSocketDebuggerUrl:status.webSocketDebuggerUrl}));return
      }catch{}
      await new Promise((r)=>setTimeout(r,200))
    }
    throw new Error('The JARVIS browser did not start.')
  })()
  try{return await starting}finally{starting=null}
}
function callCdp(url,method,params){
  return new Promise((resolve,reject)=>{
    if(!url.startsWith('ws://127.0.0.1:9223/'))return reject(new Error('Invalid local browser endpoint.'))
    const socket=new WebSocket(url),timer=setTimeout(()=>{socket.terminate();reject(new Error('Browser operation timed out.'))},10000)
    const finish=(error,result)=>{clearTimeout(timer);socket.close();error?reject(error):resolve(result)}
    socket.once('error',(error)=>finish(error))
    socket.once('open',()=>socket.send(JSON.stringify({id:1,method,params})))
    socket.on('message',(raw)=>{const message=JSON.parse(raw);if(message.id!==1)return
      if(message.error||message.result?.exceptionDetails)finish(new Error('Page operation failed. Read the page again before retrying.'))
      else finish(null,message.result)
    })
  })
}
async function cdp(url,expression,userGesture=false){return (await callCdp(url,'Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture}))?.result?.value}
const readPage=`(()=>{
 const selector=e=>{const parts=[];while(e&&e.nodeType===1&&e!==document.documentElement){let n=1,s=e;while((s=s.previousElementSibling))if(s.tagName===e.tagName)n++;parts.unshift(e.tagName.toLowerCase()+':nth-of-type('+n+')');e=e.parentElement}return 'html>'+parts.join('>')};
 return {title:document.title,url:location.href,text:document.body.innerText.slice(0,16000),controls:[...document.querySelectorAll('a,button,input,textarea,select,[role="button"]')].filter(e=>e.type!=='password'&&e.getBoundingClientRect().width>0).slice(0,100).map(e=>({selector:selector(e),type:e.type||e.tagName,href:e.tagName==="A"?e.href:undefined,name:(e.getAttribute('aria-label')||e.innerText||e.placeholder||e.name||'').slice(0,100)}))}
})()`
const youtubePage="(()=>{const videos=[];const seen=new Set();for(const a of document.querySelectorAll('a#video-title, a#video-title-link, ytd-rich-grid-media a#thumbnail')){const u=new URL(a.href,location.href);const v=u.searchParams.get('v');const title=(a.getAttribute('title')||a.textContent||a.getAttribute('aria-label')||'').trim();if(!/^[a-zA-Z0-9_-]{11}$/.test(v||'')||!title||seen.has(v))continue;seen.add(v);videos.push({title:title.slice(0,250),url:'https://www.youtube.com/watch?v='+v});if(videos.length===25)break}return {title:document.title,url:location.href,videos,playerReady:!!document.querySelector('video')}})()"
export function browserTools(approve,workspace,routine=approve,navigateNative=nativeBrowser,findVideo=findYoutubeVideo,findInstagram=findPublicInstagram){return [tool('browser','For public Google queries use search_google; for an Instagram account use find_instagram with the name or @handle. Basic public Google and Instagram links, the Snapchat homepage, and confirmed canonical public X profile links do not require another approval. Do not send the user to Instagram login to search publicly. For a requested YouTube video use find_youtube with text=title or topic, channel if known, latest when requested, and play only for an explicit play request. This searches public results, reads titles and validates a strong match and opens it in the regular browser in one call. Do not ask permission to read public titles. Open also navigates a URL in the regular Windows browser. Reuses an active same-site tab, looks for known matching tabs such as YouTube, or opens a new tab in the same window if the other tabs are unrelated. Only starts the default browser if no suitable regular Chromium window is available. For public YouTube, open https://www.youtube.com/results?search_query=... and read the returned tab, use open_video with the exact displayed link title, then use play only if playback was requested. Verified public YouTube URLs, reading search titles, and using Play need no extra approval. Opening a link by title asks if the browser cannot verify its destination beforehand; use a confirmed direct watch URL to avoid that. On other sites navigation may need approval. For general page inspection and interaction use open_isolated only with approval; that explicitly uses a separate JARVIS profile, not the regular signed-in browser.',{
  action:z.enum(['search_google','find_instagram','find_youtube','open','open_isolated','tabs','read','open_video','play','click','type','enter','close']),url:z.string().max(2000).optional(),tab:z.string().max(200).optional(),selector:z.string().max(1000).optional(),text:z.string().max(12000).optional(),channel:z.string().max(120).optional(),latest:z.boolean().optional(),play:z.boolean().optional(),
},async(args)=>{
  if(args.action==='search_google'||args.action==='find_instagram'){
    const current=await routine('Open a public search or profile',args.text??'')
    current?.()
    const result=args.action==='search_google'?{status:'search',url:googleSearch(args.text)}:await findInstagram(args.text)
    if(result.status==='need_name')return {content:[{type:'text',text:JSON.stringify(result)}]}
    if(result.status==='profile'?!publicInstagram(result.url):!publicGoogle(result.url))
      throw new Error('The search did not produce a supported public destination.')
    current?.()
    const opened=await navigateNative({action:'open',url:result.url})
    return {content:[{type:'text',text:JSON.stringify({...result,opened})}]}
  }
  if(args.action==='find_youtube'){
    const current=await routine('Find a public YouTube video',args.text??'')
    current?.()
    let found
    try { found=await findVideo({query:args.text,channel:args.channel,latest:args.latest}) }
    catch { throw new Error('The public YouTube search request failed.') }
    if(found.status!=='match')return {content:[{type:'text',text:JSON.stringify(found)}]}
    const url=found.video?.url
    if(!publicYoutube(url)||new URL(url).pathname!=='/watch')throw new Error('The search did not return a verified YouTube watch link.')
    current?.()
    const opened=await navigateNative({action:'open',url})
    let playing=false
    if(args.play && opened.verified && nativeId.test(opened.tab??'')){
      try{
        current?.()
        playing=(await navigateNative({action:'play',tab:nativeId.exec(opened.tab)[1]})).playing===true
      }catch{ /* opening already happened; do not repeat it */ }
    }
    return {content:[{type:'text',text:JSON.stringify({...found,opened,playing})}]}
  }
  const nativeTab = nativeId.exec(args.tab??'')
  if(args.action==='open'){
    const url=browserUrl(args.url)
    const active=await (publicYoutube(url)||publicGoogle(url)||publicInstagram(url)||publicSnapchat(url)||publicXProfile(url)?routine:approve)('Open in your browser',url)
    active?.()
    return {content:[{type:'text',text:JSON.stringify(await navigateNative({action:'open',url}))}]}
  }
  if(nativeTab){
    if(!['read','open_video','play'].includes(args.action))throw new Error('The normal browser connection supports only navigation and the public YouTube controls.')
    const current=await (args.action==='open_video'?approve:routine)('Control your public YouTube tab',JSON.stringify(args,null,2))
    current?.()
    const result=await navigateNative({action:args.action,tab:nativeTab[1],label:args.text})
    return {content:[{type:'text',text:JSON.stringify(result)}]}
  }
  if(args.action==='open_video')throw new Error('Choose the normal browser tab from Open first.')
  const viewing=['read','play'].includes(args.action)
  let current = await (viewing ? routine : approve)('Control JARVIS browser',JSON.stringify(args,null,2))
  await browser(workspace)
  current?.()
  let result
  if(args.action==='open_isolated'){
    if(!args.url)throw new Error('Specify a URL.')
    const instance=JSON.parse(readFileSync(join(workspace,'browser-instance.json'),'utf8'))
    const tab=await callCdp(instance.webSocketDebuggerUrl,'Target.createTarget',{url:browserUrl(args.url)})
    result={tab:tab.targetId,url:args.url,instruction:'Use read to inspect the page after it loads.'}
  }else{
    const tabs=(await fetch(endpoint+'/json/list',{signal:AbortSignal.timeout(5000)}).then((r)=>r.json())).filter((t)=>t.type==='page')
    current?.()
    if(args.action==='tabs')result=tabs.map((t)=>({id:t.id,title:t.title,url:t.url}))
    else{
      const tab=tabs.find((t)=>t.id===args.tab)
      if(!tab)throw new Error('List tabs and choose an exact tab ID first.')
      if(viewing && !publicYoutube(tab.url)){
        if(args.action==='play')throw new Error('Play is only available for a public YouTube watch page.')
        current=await approve('Read browser tab',tab.title)
        current?.()
      }
      if(args.action==='play'){
        if(new URL(tab.url).pathname!=='/watch')throw new Error('Open the matching YouTube watch link first.')
        result=await cdp(tab.webSocketDebuggerUrl, "(async()=>{if(location.protocol!=='https:'||!['www.youtube.com','youtube.com','m.youtube.com'].includes(location.hostname)||location.port||location.pathname!=='/watch')throw Error('Not a YouTube video');const v=document.querySelector('video');if(!v)throw Error('The player is still loading');await v.play();return {playing:!v.paused,title:document.title,url:location.href}})()",true)
        if(!result?.playing)throw new Error('YouTube did not confirm playback.')
      }else if(args.action==='close'){
        const response=await fetch(endpoint+'/json/close/'+encodeURIComponent(tab.id),{signal:AbortSignal.timeout(5000)})
        if(!response.ok)throw new Error('Could not close the tab.');result={closed:true}
      }else if(args.action==='read'){
        const readingPublic=publicYoutube(tab.url)
        const expression=readingPublic
          ? '(()=>{if(!('+publicYoutube.toString()+')(location.href))throw Error("The public YouTube tab navigated");return '+youtubePage+'})()'
          : readPage
        result=await cdp(tab.webSocketDebuggerUrl,expression)
      }
      else{
        if(!args.selector)throw new Error('Read the page and select an exact control first.')
        const expression=`(()=>{const e=document.querySelector(${JSON.stringify(args.selector)});if(!e||e.type==='password')throw Error('Unavailable control');e.focus();${args.action==='click'?'e.click();':args.action==='type'?`if(!['INPUT','TEXTAREA'].includes(e.tagName))throw Error('Not a text field');const setter=Object.getOwnPropertyDescriptor(e.tagName==='INPUT'?HTMLInputElement.prototype:HTMLTextAreaElement.prototype,'value').set;setter.call(e,${JSON.stringify(args.text??'')});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));`:`if(!e.form)throw Error('Use the visible submit button');e.form.requestSubmit();`}return {completed:true};})()`
        result=await cdp(tab.webSocketDebuggerUrl,expression)
      }
    }
  }
  return {content:[{type:'text',text:JSON.stringify(result)}]}
})]}
