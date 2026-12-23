import {createServer} from 'node:http'
import {readFile,stat} from 'node:fs/promises'
import {realpathSync} from 'node:fs'
import {resolve,relative,isAbsolute,extname,sep} from 'node:path'

const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2'}
export async function previewFile(root,pathname){
 let path;try{path=decodeURIComponent(pathname)}catch{throw new Error('Invalid path')}
 const parts=path.split('/').filter(Boolean)
 if(!parts.length||parts.some(p=>p.startsWith('.')||p.includes('\\')||p.includes(':')||/secret|credential|api.?key|token/i.test(p)))throw new Error('Invalid path')
 const base=realpathSync(root)
 const file=realpathSync(resolve(base,...parts,path.endsWith('/')?'index.html':''))
 const rel=relative(base,file)
 if(!rel||rel.startsWith('..'+sep)||rel==='..'||isAbsolute(rel)||!types[extname(file).toLowerCase()])throw new Error('File unavailable')
 const info=await stat(file);if(!info.isFile()||info.size>10*1024*1024)throw new Error('File unavailable')
 return {file,type:types[extname(file).toLowerCase()]}
}
export function previewServer(root){
 return createServer(async(req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
  if(!/^127\.0\.0\.1:\d+$/.test(req.headers.host||'')){res.writeHead(403).end();return}
  if(req.url==='/health'){res.writeHead(200,{'content-type':'application/json'}).end('{"preview":true}');return}
  try{
   const {file,type}=await previewFile(root,new URL(req.url,'http://127.0.0.1').pathname)
   const body=await readFile(file)
   res.writeHead(200,{'content-type':type+'; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"})
   res.end(req.method==='HEAD'?undefined:body)
  }catch{res.writeHead(404).end('Project file unavailable')}
 })
}
