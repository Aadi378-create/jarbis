import { fetchText } from './net.mjs'

const YOUTUBE = 'https://www.youtube.com'
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
const AGE_UNITS = {second:1,minute:60,hour:3600,day:86400,week:604800,month:2592000,year:31536000,sec:1,min:60,hr:3600,wk:604800,mo:2592000,yr:31536000}
const STOP = new Set('a an and in the video videos on youtube of for is his her to with me please latest newest recent most uploaded upload about'.split(' '))
const safeText = (field,max=250) => {
 const rendered = field?.simpleText ?? field?.runs?.map(r=>r?.text??'').join('') ?? ''
 return typeof rendered==='string' ? rendered.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max) : ''
}
function terms(s){return s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/['’]/g,'').match(/[a-z0-9]+/g)??[]}
const channelKey = s => terms(s).join('').replace(/whos(?!e)/g,'whose')
function ageSeconds(s){
 const m=/^(\d+|a|an|one)\s+(second|minute|hour|day|week|month|year|sec|min|hr|wk|mo|yr)s?\s+ago$/i.exec(s)
 if(!m)return Infinity
 return (Number(m[1])||1)*AGE_UNITS[m[2].toLowerCase()]
}
export function extractYoutubeData(html){
 const marker=/(?:\bvar\s+ytInitialData\s*=|\bwindow\s*\[\s*["']ytInitialData["']\s*\]\s*=)\s*/.exec(html)
 if(!marker)return null
 const start=marker.index+marker[0].length
 if(html[start]!=='{')return null
 let depth=0,quoted=false,escape=false
 for(let i=start;i<html.length;i++){
  const c=html[i]
  if(quoted){
   if(escape)escape=false
   else if(c==='\\')escape=true
   else if(c==='"')quoted=false
  }else{
   if(c==='"')quoted=true
   else if(c==='{')depth++
   else if(c==='}' && --depth===0){
    try{return JSON.parse(html.slice(start,i+1))}catch{return null}
   }
  }
 }
 return null
}
function watchId(endpoint, videoId){
 const raw=endpoint?.commandMetadata?.webCommandMetadata?.url
 if(!VIDEO_ID.test(videoId) || endpoint?.watchEndpoint?.videoId!==videoId || typeof raw!=='string')return false
 try{
  const u=new URL(raw,YOUTUBE)
  return u.origin===YOUTUBE && !u.username && !u.password && u.pathname==='/watch' && u.searchParams.get('v')===videoId
 }catch{return false}
}
export function parseYoutubeResults(html){
 if(typeof html!=='string' || html.length>4_000_000)return []
 const data=extractYoutubeData(html)
 const root=data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents
 if(!Array.isArray(root))return []
 const videos=[]
 const seen=new Set()
 // Only first-party organic video cards. Do not recursively accept ads, shorts, redirects or arbitrary markup.
 for(const section of root.slice(0,30)){
  const items=section?.itemSectionRenderer?.contents
  if(!Array.isArray(items))continue
  for(const item of items.slice(0,100)){
   const v=item?.videoRenderer
   if(!v || !watchId(v.navigationEndpoint,v.videoId) || seen.has(v.videoId))continue
   const title=safeText(v.title)
   const channel=safeText(v.ownerText??v.longBylineText??v.shortBylineText,120)
   if(!title || !channel)continue
   seen.add(v.videoId)
   videos.push({title,channel,published:safeText(v.publishedTimeText,60),url:YOUTUBE+'/watch?v='+v.videoId})
   if(videos.length>=35)return videos
  }
 }
 return videos
}
export function pickYoutubeVideo(videos,{query,channel='',latest=false}){
 const requestedChannel=channelKey(channel)
 const titleNeedles=[...new Set(terms(query).filter(t=>!STOP.has(t) && (!requestedChannel || t!==requestedChannel) && !terms(channel).includes(t)))]
 if(!titleNeedles.length)return {status:'no_match',candidates:[]}
 const ranked=videos.flatMap(v=>{
  const owner=channelKey(v.channel)
  if(requestedChannel && owner!==requestedChannel)return []
  const title=terms(v.title)
  const titleSet=new Set(title)
  // If the user did not supply the channel separately, a word like 'mrwhosetheboss'
  // is still useful as the owner and is not required inside the video title.
  const expected=titleNeedles.filter(t=>t!==owner)
  if(!expected.length || expected.some(t=>!titleSet.has(t)))return []
  const exact = title.join(' ')===expected.join(' ')
  const phrase = title.join(' ').includes(expected.join(' '))
  const ownerIncluded=titleNeedles.includes(owner)
  return [{v, age:ageSeconds(v.published), strength:(exact?8:phrase?4:0)+(ownerIncluded?12:0)}]
 })
 if(!ranked.length)return {status:'no_match',candidates:[]}
 const candidates=ranked
  .sort((a,b)=>{
   if(latest) {
    const diff=a.age-b.age
    if(!Number.isNaN(diff) && diff!==0)return diff
   }
   return b.strength-a.strength
  })
 const [first,second]=candidates
 if(latest && !Number.isFinite(first.age))return {status:'ambiguous',candidates:candidates.slice(0,4).map(x=>x.v)}
 if(second && (latest ? second.age===first.age : second.strength===first.strength))
   return {status:'ambiguous',candidates:candidates.slice(0,4).map(x=>x.v)}
 return {status:'match',video:first.v}
}
export async function findYoutubeVideo({query,channel='',latest=false}, get=fetchText){
 const q=String(query??'').trim()
 const ch=String(channel??'').trim()
 if(q.length<2||q.length>200||ch.length>120)throw new Error('Specify the video title or topic and, if known, the channel.')
 let last
 const aliases=ch?[...new Set([ch,channelKey(ch)].filter(Boolean))]:['']
 for(const alias of aliases){
  const url=new URL('/results',YOUTUBE)
  url.searchParams.set('search_query',[alias,q].filter(Boolean).join(' '))
  const page=await get(url.href,{maxBytes:4_000_000,timeoutMs:6500,accept:'text/html'})
  const observed=new URL(page.url)
  if(observed.origin!==YOUTUBE||observed.pathname!=='/results'||page.type!=='text/html')
   return {status:'unverified_results',searchUrl:url.href}
  const videos=parseYoutubeResults(page.text)
  if(!videos.length)return {status:'unverified_results',searchUrl:url.href}
  last={...pickYoutubeVideo(videos,{query:q,channel:ch,latest}),searchUrl:url.href}
  if(last.status!=='no_match')return last
 }
 return last
}
