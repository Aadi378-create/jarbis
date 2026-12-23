import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import type { ReactNode } from 'react'

function ReplyContent({text,copy}:{text:string;copy:(text:string)=>void}) {
  const parts:ReactNode[]=[]
  const pattern=/```([^\n`]*)\r?\n([\s\S]*?)(?:```|$)/g
  let cursor=0,match:RegExpExecArray|null
  while((match=pattern.exec(text))){
    if(match.index>cursor)parts.push(<p className="chat-prose" key={'p'+cursor}>{text.slice(cursor,match.index)}</p>)
    const code=match[2]
    parts.push(<div className="chat-code" key={'c'+match.index}><div><span>{match[1].trim()||'Code'}</span><button onClick={()=>copy(code)}>Copy code</button></div><pre><code>{code}</code></pre></div>)
    cursor=pattern.lastIndex
  }
  if(cursor<text.length)parts.push(<p className="chat-prose" key={'p'+cursor}>{text.slice(cursor)}</p>)
  return <>{parts}</>
}

export function ChatPanel({ onSend, onStop, onTextMode }: { onSend: (text: string,quality:'fast'|'deep'|'codex'|'local') => Promise<void>; onStop: () => void; onTextMode:()=>void }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [quality,setQuality]=useState<'fast'|'deep'|'codex'|'local'>('fast')
  const [notice,setNotice]=useState('')
  const [elapsed,setElapsed]=useState(0)
  const [cooldown,setCooldown]=useState(0)
  const phase=useStore((s)=>s.phase)
  const turns = useStore((s) => s.turns)
  const error = useStore((s) => s.error)
  const retryStatus = useStore((s) => s.retryStatus)
  const providerName = useStore((s) => s.providerName)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open) end.current?.scrollIntoView({ block: 'nearest' }) }, [turns, open])
  useEffect(()=>{
    if(!sending)return
    const start=Date.now();setElapsed(0)
    const timer=setInterval(()=>setElapsed(Math.floor((Date.now()-start)/1000)),1000)
    return ()=>clearInterval(timer)
  },[sending])
  useEffect(()=>{
    const seconds=error&&/rate|limit/i.test(error)?Number(error.match(/in (\d+) seconds/)?.[1]||0):0
    setCooldown(seconds)
    if(!seconds)return
    const until=Date.now()+seconds*1000
    const timer=setInterval(()=>{const remaining=Math.max(0,Math.ceil((until-Date.now())/1000));setCooldown(remaining);if(!remaining)clearInterval(timer)},1000)
    return ()=>clearInterval(timer)
  },[error])
  const copy=(text:string)=>{void navigator.clipboard.writeText(text).then(()=>setNotice('Copied.')).catch(()=>setNotice('Clipboard unavailable. Select the text and copy it manually.'))}
  function exportChat(){
    const blob=new Blob([turns.map((turn)=>'## '+(turn.role==='user'?'You':'JARVIS')+'\n\n'+turn.text).join('\n\n')],{type:'text/markdown;charset=utf-8'})
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='JARVIS-chat.md';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  async function send() {
    const text = draft.trim()
    if (!text || sending || cooldown>0) return
    setSending(true); setDraft('')
    setNotice('')
    try { await onSend(text,quality) } finally { setSending(false) }
  }
  return <>
    <button className="chat-toggle" onClick={() => {if(!open)onTextMode();setOpen(!open)}} aria-expanded={open}>{open ? 'Hide chat' : 'Text chat'}</button>
    {open && <section className="chat-panel" aria-label="JARVIS text chat">
      <header><strong>Chat with JARVIS</strong><span>Text replies · no microphone needed</span><button onClick={() => setOpen(false)} aria-label="Close chat">×</button></header>
      <div className="chat-messages" role="log" aria-live="polite">
        <div className="chat-options"><label>Reasoning <select value={quality} disabled={sending} onChange={(e)=>setQuality(e.target.value as 'fast'|'deep'|'codex'|'local')}><option value="fast">Auto / quick replies</option><option value="local">Local / offline chat</option><option value="codex">Codex / coding (ChatGPT)</option><option value="deep">Deeper reasoning (slower)</option></select></label><button onClick={exportChat} disabled={!turns.length}>Export chat</button></div>
        <small className="chat-plan-note">Groq uses Gemini, then the local model as configured backups. Coding uses Codex. Local mode stays on this PC and supports chat only.</small>
        <div className="chat-starters">{[
          ['Code','Create a Python project that prints hello. Save the files and test it if Python is installed.'],
          ['App builder','Make a replica of Swiggy as a working local web app with restaurant search, menus, cart quantities, totals and a demo checkout. Save the project, run checks and start a localhost preview. Use sample data.'],
          ['Logisim','Create a half-adder Logisim circuit and its reference truth table. Save them in a new project folder.'],
          ['Memory','What useful facts and preferences do you remember about me?'],
        ].map(([label,prompt])=><button key={label} disabled={sending} onClick={()=>{if(label==='App builder')setQuality('codex');setDraft(prompt)}}>{label}</button>)}</div>
        {!turns.length && <p>Ask a question, request code, or describe a Logisim circuit.</p>}
        {turns.map((turn) => <article key={turn.id} className={'chat-'+turn.role}><b>{turn.role === 'user' ? 'You' : 'JARVIS'}</b><ReplyContent text={turn.text} copy={copy}/>{turn.role === 'jarvis' && turn.text && <button onClick={() => copy(turn.text)}>Copy reply</button>}</article>)}
        {sending && <p className="chat-progress">Working… <button onClick={onStop}>Stop</button></p>}
        {error && <p role="alert" className="chat-error">{error}</p>}
        {sending&&<p>{phase==='tooling'?'Using tools':phase==='speaking'?'Receiving reply':'Waiting for reply'} · {elapsed}s</p>}
        {providerName&&<small>Last provider: {providerName}</small>}
        {retryStatus&&<p role="status">{retryStatus}</p>}
        {cooldown>0&&!retryStatus&&<p role="status">Provider cooldown: {cooldown}s. Automatic retries have stopped.</p>}
        {notice&&<p role="status">{notice}</p>}
        <div ref={end} />
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void send() }}>
        <textarea aria-label="Message JARVIS" placeholder="Type a message. Enter sends; Shift+Enter adds a line." value={draft} maxLength={12000} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void send()} }} />
        <button type="submit" disabled={sending || cooldown>0 || !draft.trim()}>Send</button>
      </form>
    </section>}
  </>
}
