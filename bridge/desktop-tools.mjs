import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { tool } from './mcp-tools.mjs'

export const routineDesktop = args => ['apps','windows'].includes(args.action) ||
  (args.action==='open' && ['notepad','calculator','file explorer','paint'].includes(args.name?.toLowerCase()))

export function desktopTools(approve,running,launch=spawn,unlocked,routine=approve){
  return [tool('desktop','Control Windows apps through accessibility. List apps, open an exact app name, list windows, close a window by its observed handle, focus, inspect controls (set query to a literal to avoid truncation; no match only means not found in the visible scan), click an exact control id, type, or press a key. To close an app: list windows then use close, not Alt+F4. A close request may leave a save prompt; do not claim it closed until confirmed by listing windows. Never discard unsaved work unless explicitly requested. Do not guess IDs. Elevated/custom-rendered apps may be unavailable.',{
    action:z.enum(['apps','open','windows','close','focus','inspect','click','type','key']),
    name:z.string().max(200).optional(),query:z.string().trim().min(1).max(140).optional(),handle:z.string().regex(/^\d+$/).optional(),id:z.string().max(250).optional(),
    text:z.string().max(12000).optional(),key:z.enum(['enter','tab','escape','ctrl+a','ctrl+c','ctrl+v','ctrl+s','ctrl+z','alt+f4','down','up','space']).optional(),
  },async(args)=>{
    const current = await (routineDesktop(args)?routine:approve)('Control Windows application',JSON.stringify(args,null,2))
    if(unlocked)await unlocked(); current?.();
    const result=await new Promise((resolve,reject)=>{
      const exe=fileURLToPath(new URL('../PcControl.exe',import.meta.url))
      const child=launch(exe,[],{windowsHide:true,shell:false,stdio:['pipe','pipe','pipe']})
      running.add(child);let output=''
      const timer=setTimeout(()=>child.kill(),15000)
      child.stdout.on('data',(chunk)=>{output+=chunk;if(output.length>250000)child.kill()})
      child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(args))
      child.once('error',(error)=>{clearTimeout(timer);running.delete(child);reject(error)})
      child.once('close',(code)=>{
        clearTimeout(timer);running.delete(child)
        console.log('[jarvis] desktop action='+args.action+' exit='+code)
        if(code!==0){let error;try{error=JSON.parse(output).error}catch{}reject(new Error(error||output||'Windows control helper failed.'))}
        else resolve(output)
      })
    })
    return {content:[{type:'text',text:result}]}
  })]
}
