// Exact, small commands only: no shell text, URLs, guessed handles or model inference.
export function quickAction(text) {
  const match=text.trim().match(/^(?:(?:hey[, ]+)?jarvis[, ]+)?(?:please )?(?:open|launch|start) (?:the )?(notepad|calculator|file explorer|paint)(?: app)?(?: please)?[.!]?$/i)
  return match?{action:'open',name:match[1].toLowerCase()}:null
}

function cleanSpeech(text) {
 return text.trim().replace(/[.!?]+$/,'').replace(/[\u2018\u2019]/g,"'")
   .replace(/^(?:(?:hello|hey|hi|ok|okay)[,\s]+)?jarvis[,\s]+/i,'')
}

/** Direct route for clear, verbal YouTube video requests; no model turn required. */
export function youtubeRequest(text) {
 const cleaned=cleanSpeech(text)
 const m=/^(?:(?:hey[, ]+)?jarvis[, ]+)?(?:(?:can|could|would) you(?: please)? |i want you to |please )?(open|play|find|show me)\s+(.+)$/i.exec(cleaned)
 if(!m)return null
 // A natural one-breath request can name the creator first, then the video.
 // Treat it as one verified search/open, not an intermediate channel action.
 const compound=/^(.{2,120}?)\s+(?:channel\s+)?on\s+youtube[\s,]+(?:and(?:\s+then)?|then)\s+(find|open|play|show me|look up)\s+(?:(?:his|her|their|the|a)\s+)?(?:(latest|newest|recent|most recent)\s+)?video\s+(?:on|about|of|covering)\s+(.{3,200})$/i.exec(m[2])
 if(compound){
   const [,channel,verb,recency,topic]=compound
   if(/https?:|www\.|(?:\b(?:and|then)\s+(?:open|find|search|play|send|post|download)\b)/i.test(channel+' '+topic))return null
   return {action:'find_youtube',text:topic.trim(),channel:channel.trim(),latest:!!recency,play:m[1].toLowerCase()==='play'||verb.toLowerCase()==='play'}
 }
 let phrase=m[2].replace(/(?: for me)? please$/i,'').trim()
 // A creator can be described as a YouTuber without YouTube being the destination.
 if(/\b(?:instagram|snapchat|facebook|tiktok|twitter)\b|(?:\b(?:on|in)\s+x\b|\bx\s+profile\b)/i.test(phrase) &&
    !/\b(?:on|in)\s+youtube$/i.test(phrase))return null
 const site=/(?:^on\s+youtube\b|\b(?:on|in)\s+youtube$|^(?:the\s+)?youtube\s+(?:video|clip)\b|\byoutube\s+(?:video|clip)$)/i.test(phrase)
 phrase=phrase.replace(/^on youtube[,:]?\s+/i,'').replace(/\s+(?:on|in) youtube$/i,'').replace(/^(?:the\s+)?youtube\s+(?:video|clip)\s+/i,'')
 const isVideo=/\bvideo\b/i.test(phrase)
 if(!site&&!isVideo)return null
 let channel='', title=''
 const possessive=/^(.+)'s\s+(.+?)\s+video$/i.exec(phrase)
 const by=/^(.+?)\s+by\s+(.+)$/i.exec(phrase)
 if(possessive){channel=possessive[1];title=possessive[2]}
 else if(by){channel=by[2];title=by[1]}
 else if(site){title=phrase}
 else return null
 if(!site && /^\s*(?:my|our|your|that|this|the)\b/i.test(channel))return null
 if(/https?:|www\.|(?:\b(?:and|then)\s+(?:open|find|search|play)\b)/i.test(phrase))return null
 const latest=/\b(?:latest|recent|newest|most recent)\b/i.test(title)
 title=title.replace(/\b(?:most recent|latest|recent|newest)\b/gi,' ').replace(/\bvideo$/i,'').replace(/\s+/g,' ').trim()
 if(title.length<3 || title.length>200 || channel.length>120 || /^(?:a|the|my|some|any|a video|the video|youtube)$/i.test(title))return null
 return {action:'find_youtube',text:title,channel:channel.trim(),latest,play:m[1].toLowerCase()==='play'}
}
export function publicBrowserRequest(text){
 const phrase=text.trim().replace(/[.!?]+$/,'').replace(/[’‘]/g,"'")
  .replace(/^(?:hey[, ]+)?jarvis[, ]+/i,'').replace(/^(?:(?:can|could|would) you(?: please)? |i want you to |please )/i,'')
 const site=/^(?:open|launch|go to)\s+(google|instagram|youtube|snapchat)$/i.exec(phrase)
 if(site)return {action:'open',url:'https://www.'+site[1].toLowerCase()+'.com/'}
 const google=/^(?:(?:open\s+)?google\s+and\s+search(?:\s+for)?|(?:search|look up)\s+(?:google|the web)(?:\s+for)?|google)\s+(.+)$/i.exec(phrase)
 if(google)return {action:'search_google',text:google[1]}
 const instagram=/^(?:open\s+instagram\s+and\s+search(?:\s+for)?|search(?:\s+on)?\s+instagram(?:\s+for)?|(?:find|open|look up))\s+(.+)$/i.exec(phrase)
 if(instagram && (/instagram/i.test(phrase)||/^\s*@/.test(instagram[1]))){
  const subject=instagram[1].replace(/\s+(?:on|in)\s+instagram$/i,'').trim()
  if(/instagram/i.test(phrase) && subject && !/^https?:/i.test(subject))return {action:'find_instagram',text:subject}
 }
 const creator=/^(?:open|show me|go to)\s+(?:the\s+)?(?:youtube\s+channel\s+)?(@?[a-z][a-z0-9_.-]{2,29})(?:'s\s+channel|\s+channel)?\s+on\s+youtube$/i.exec(phrase)
 if(creator)return {action:'open',url:'https://www.youtube.com/@'+creator[1].replace(/^@/,'')}
 const x=/^(?:open|show me|go to)\s+@([a-z0-9_]{1,15})\s+on\s+(?:x|twitter)$/i.exec(phrase)
 if(x)return {action:'open',url:'https://x.com/'+x[1]}
 const youtubeChannel=/^(?:open|show me|go to)\s+(@?[a-z][a-z0-9_.-]{2,29})(?:'s|\s+the)?\s+youtube\s+channel$/i.exec(phrase)
 if(youtubeChannel)return {action:'open',url:'https://www.youtube.com/@'+youtubeChannel[1].replace(/^@/,'')}
 return null
}