import { fetchText } from './net.mjs'
import { extractYoutubeData } from './youtube-search.mjs'

const WEB = 'https://www.google.com'
const INSTA = 'https://www.instagram.com'
const YOUTUBE = 'https://www.youtube.com'
const reserved=new Set(('accounts account direct inbox explore p reel reels stories story tv oauth challenge login logout signup '+
 'settings privacy terms about business help developers api graphql download contact activity ads media share web embeds '+
 'emails notifications security sessions directory users press data create password recovery checkpoint connect graph').split(' '))
const controls=/[\u0000-\u001f\u007f]/
function url(raw){
 try{const u=new URL(raw);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash?u:null}catch{return null}
}
export function instagramHandle(raw){
 const m=/^@?([a-z0-9._]{1,30})$/i.exec(raw??'')
 return m&&!reserved.has(m[1].toLowerCase())&&!m[1].startsWith('.')&&!m[1].endsWith('.')&&!m[1].includes('..')?m[1].toLowerCase():null
}
export function publicInstagram(raw){
 const u=url(raw)
 if(!u||!['instagram.com','www.instagram.com'].includes(u.hostname)||u.search)return false
 return u.pathname==='/'||!!/^\/[a-z0-9._]+\/?$/i.test(u.pathname)&&!!instagramHandle(u.pathname.replaceAll('/',''))
}
export function googleSearch(query){
 const q=String(query??'').trim()
 if(q.length<2||q.length>500||controls.test(q))throw new Error('Specify something to search for.')
 const u=new URL('/search',WEB);u.searchParams.set('q',q);return u.href
}
export function publicGoogle(raw){
 const u=url(raw)
 if(!u||!['www.google.com','google.com'].includes(u.hostname))return false
 if(u.pathname==='/')return !u.search
 if(u.pathname!=='/search'||[...u.searchParams.keys()].join()!=='q')return false
 const q=u.searchParams.get('q')??''
 return q.trim().length>=2&&q.length<=500&&!controls.test(q)
}
function compact(s){return s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^a-z0-9._]/g,'').replace(/whos(?!e)/g,'whose')}
function linkedProfile(raw){
 if(typeof raw!=='string')return null
 let u
 try{u=new URL(raw,YOUTUBE)}catch{return null}
 if(u.origin===YOUTUBE&&u.pathname==='/redirect'){
  // Extract a link that the named creator published; never follow the redirect itself.
  const q=u.searchParams.get('q')
  if(!q)return null
  try{u=new URL(q)}catch{return null}
 }
 if(!publicInstagram(u.href)||u.pathname==='/')return null
 const handle=instagramHandle(u.pathname.replaceAll('/',''))
 return handle?new URL('/'+handle+'/',INSTA).href:null
}
export function instagramFromYoutube(html,identity){
 if(typeof html!=='string'||html.length>4_000_000)return null
 const data=extractYoutubeData(html)
 const metadata=data?.metadata?.channelMetadataRenderer
 if(!metadata?.title||typeof metadata.title!=='string'||!identity)return null
 const accepted=compact(identity)
 const vanity=typeof metadata.vanityChannelUrl==='string'?metadata.vanityChannelUrl.replace(/^https:\/\/www\.youtube\.com\/@/,''):''
 if(accepted!==compact(metadata.title)&&(!vanity||accepted!==compact(vanity)))return null
 const links=new Set()
 const visit=(node,depth)=>{
  if(!node||typeof node!=='object'||depth>24)return
  const external=node.channelExternalLinkViewModel
  if(external&&String(external.title?.content??'').trim().toLowerCase()==='instagram'){
   for(const route of external.link?.commandRuns??[]){
    const raw=route?.onTap?.innertubeCommand?.urlEndpoint?.url
    const target=linkedProfile(raw)
    if(target)links.add(target)
   }
  }
  for(const next of Object.values(node))visit(next,depth+1)
 }
 visit(data.contents,0);visit(data.onResponseReceivedEndpoints,0);visit(data.engagementPanels,0)
 return links.size===1?{url:[...links][0],channel:metadata.title.slice(0,120)}:null
}
export async function findPublicInstagram(text,{get=fetchText}={}){
 const query=String(text??'').trim()
 if(!query||query.length>120||controls.test(query))return {status:'need_name'}
 if(query.startsWith('@')){
  const handle=instagramHandle(query)
  return handle?{status:'profile',url:INSTA+'/'+handle+'/',proof:'specified_handle'}:{status:'need_name'}
 }
 const alias=compact(query)
 if(alias.length<3)return {status:'need_name'}
 if(/^[a-z0-9._]{3,30}$/i.test(alias)){
  const channel=YOUTUBE+'/@'+alias+'/about'
  try{
   const response=await get(channel,{maxBytes:4_000_000,timeoutMs:6500,accept:'text/html'})
   const source=url(response.url)
   if(source?.origin===YOUTUBE&&/^\/@[\w.-]+\/about\/?$/i.test(source.pathname)&&response.type==='text/html'){
    const found=instagramFromYoutube(response.text,query)
    if(found)return {status:'profile',url:found.url,proof:'creator_link',channel:found.channel}
   }
  }catch{ /* Some people have no public channel or external link; do not guess an Instagram account. */ }
 }
 return {status:'search',url:googleSearch('site:instagram.com '+query)}
}

export function publicSnapchat(raw){
 const u=url(raw)
 return !!u&&['www.snapchat.com','snapchat.com'].includes(u.hostname)&&u.pathname==='/'&&!u.search
}
const xReserved=new Set(('home explore notifications messages bookmarks lists communities settings i intent compose search login logout signup '+
 'account accounts oauth session sessions direct inbox auth privacy tos terms about help support download ads advertise places '+
 'jobs business developer developers api graphql verified premium subscriptions monetization widgets share follow access requests takeover account_analytics direct_messages oauth2 activity apps contacts devices downloads favorites followers following friendships invitations invite list media mentions newtwitter positions public_timeline replies retweet rules saved_searches sent signin statuses translate trends tweet tweets users welcome who_to_follow').split(' '))
export function publicXProfile(raw){
 const u=url(raw)
 if(!u||u.hostname!=='x.com'||u.search)return false
 const match=/^\/([a-z0-9_]{1,15})\/?$/i.exec(u.pathname)
 return !!match&&!xReserved.has(match[1].toLowerCase())
}