import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {previewServer} from '../bridge/project-preview.mjs'
const root=fileURLToPath(new URL('../workspace/projects/',import.meta.url));mkdirSync(root,{recursive:true})
const server=previewServer(root)
server.on('error',()=>{console.error('[jarvis] Project preview unavailable: port 8792 may be occupied.');process.exitCode=1})
server.listen(8792,'127.0.0.1',()=>console.log('[jarvis] Project previews on http://127.0.0.1:8792/<project>/'))
