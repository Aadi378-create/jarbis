import { existsSync, mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { tool } from './mcp-tools.mjs'
import { design, buildCircuit } from './logisim.mjs'

export function projectTools(root,pathFor,approve){
 const result=(value)=>({content:[{type:'text',text:JSON.stringify(value)}]})
 async function save(files,overwrite){
   const paths=files.map((file)=>pathFor(root,file.path))
   if(new Set(paths.map((path)=>path.toLowerCase())).size!==paths.length)throw new Error('Duplicate file paths.')
   if(files.reduce((n,file)=>n+file.content.length,0)>160000)throw new Error('Project batch is too large. Save smaller batches.')
   if(!overwrite&&paths.some(existsSync))throw new Error('A file already exists. Inspect it before choosing overwrite=true.')
   const current=await approve('Save project files',files.map((file,i)=>paths[i]+'\n'+file.content).join('\n\n'))
   current?.()
   for(let i=0;i<files.length;i++){
     pathFor(root,files[i].path);mkdirSync(dirname(paths[i]),{recursive:true});await writeFile(paths[i],files[i].content,{encoding:'utf8',flag:overwrite?'w':'wx'})
   }
   return paths
 }
 return [
   tool('coding_project','Create coding projects from multiple text files inside the work folder. Use for C, Python, JavaScript, HTML/CSS and other source files. Prefer runnable files over merely describing a plan. Inspect existing files before changing them. Use run_command to detect installed compilers/runtimes, build and test; never claim a successful test without actual output. Files in a batch are written sequentially, not as an atomic transaction.',{
     files:z.array(z.object({path:z.string().min(1),content:z.string().max(80000)})).min(1).max(20),overwrite:z.boolean().default(false),
   },async({files,overwrite})=>result({saved:await save(files,overwrite),tested:false})),
   tool('logisim_project','Create a Logisim 2.7.1 .circ file and a reference truth-table CSV. Choose a half adder, full adder, 4-bit ripple adder, or a custom single-bit AND/OR/NOT combinational netlist. This verifies the abstract Boolean netlist exhaustively, not the rendered Logisim simulation. For sequential circuits use coding_project to author .circ XML, and validate in Logisim before claiming it works. Open the saved .circ using run_command or desktop app tools when requested.',{
     path:z.string().regex(/\.circ$/i),template:z.enum(['half_adder','full_adder','ripple_adder_4bit','custom']),
     netlist:z.object({inputs:z.array(z.string()),gates:z.array(z.object({id:z.string(),op:z.enum(['and','or','not']),from:z.array(z.string())})),outputs:z.array(z.object({name:z.string(),from:z.string()}))}).optional(),overwrite:z.boolean().default(false),
   },async({path,template,netlist,overwrite})=>{
     if(template==='custom'&&!netlist)throw new Error('Custom circuits require a netlist.')
     const built=buildCircuit(template==='custom'?netlist:design(template))
     const files=await save([{path,content:built.circ},{path:path.replace(/\.circ$/i,'_truth_table.csv'),content:built.csv}],overwrite)
     return result({saved:files,referenceRows:built.rows.length,validation:'Boolean reference evaluation completed. Native Logisim rendering and simulation still need checking.'})
   }),
 ]
}
