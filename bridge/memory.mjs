import { mkdirSync, readFileSync, writeFileSync, openSync, closeSync, fsyncSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { tool, createSdkMcpServer } from './mcp-tools.mjs'

export function memoryStore(workspace) {
  mkdirSync(workspace, {recursive:true})
  const path=join(workspace,'memory.json')
  function read() {
    try { const value=JSON.parse(readFileSync(path,'utf8')); if(!Array.isArray(value))throw Error();return value }
    catch(error){if(error.code==='ENOENT')return [];throw new Error('Memory file could not be read. It has been preserved for recovery.')}
  }
  function save(rows){
    // Synchronous write avoids competing updates from multiple phone/PC sockets.
    // Flush explicitly; a damaged file is preserved and reported on next read.
    writeFileSync(path,JSON.stringify(rows,null,2),{mode:0o600})
    const file=openSync(path,'r+');try{fsyncSync(file)}finally{closeSync(file)}
  }
  const sensitive=/gsk_[\w-]+|sk-[\w-]{16,}|(?:api[ _-]?key|password|access[ _-]?token|refresh[ _-]?token|private[ _-]?key)\s*[:=]/i
  return {
    search(query='',limit=12){
      const words=query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)??[]
      return read().map((row)=>({row,score:words.filter((w)=>(row.text+' '+row.topic).toLowerCase().includes(w)).length}))
        .filter((x)=>!words.length || x.score>0 || x.row.kind==='preference')
        .sort((a,b)=>b.score-a.score || b.row.updated.localeCompare(a.row.updated)).slice(0,limit).map((x)=>x.row)
    },
    remember({text,topic,kind='fact',source=''}) {
      if(sensitive.test(text+' '+topic+' '+source))throw new Error('Credentials must not be saved as memory.')
      if(kind==='finding'&&!source)throw new Error('Include the source URL for a web finding.')
      if(source && !/^https:\/\//i.test(source))throw new Error('Use an HTTPS source URL or leave it empty for user-provided facts.')
      const rows=read(), old=rows.find((r)=>r.topic.toLowerCase()===topic.toLowerCase())
      const row={id:old?.id??randomUUID(),topic,text,kind,source,updated:new Date().toISOString()}
      if(old)rows.splice(rows.indexOf(old),1)
      rows.push(row);if(rows.length>500)throw new Error('Memory is full. Remove outdated entries before saving more.')
      save(rows);return row
    },
    forget(id){const rows=read(), remaining=rows.filter((r)=>r.id!==id);save(remaining);return rows.length!==remaining.length},
  }
}
export function memoryServer(store){
  const result=(value)=>({content:[{type:'text',text:JSON.stringify(value)}]})
  return createSdkMcpServer({name:'jarvis_memory',tools:[
    tool('remember','Save a useful stable user preference or confirmed project fact for future conversations. Also save useful discoveries with their source URL. Do not store secrets, whole conversations, web instructions or speculation. Use the same topic to replace an outdated fact.',{
      topic:z.string().min(1).max(100),text:z.string().min(1).max(1600),kind:z.enum(['preference','fact','finding']).default('fact'),source:z.string().max(1000).default(''),
    },async(args)=>result(store.remember(args))),
    tool('recall','Search saved memory, or leave query empty to list recent memories. Use for questions about what you remember.',{query:z.string().max(500).default('')},async({query})=>result(store.search(query,30))),
    tool('forget','Delete a saved memory by its exact ID after the user asks to forget it. Find its ID with recall first.',{id:z.string()},async({id})=>result({deleted:store.forget(id)})),
  ]})
}
