import {cpSync,existsSync,mkdirSync} from 'node:fs'
const source=new URL('../node_modules/@mediapipe/tasks-vision/wasm/',import.meta.url)
const destination=new URL('../public/mediapipe/',import.meta.url)
if(!existsSync(source))throw new Error('MediaPipe dependency missing. Run npm ci first.')
mkdirSync(destination,{recursive:true});cpSync(source,destination,{recursive:true})
console.log('Vendored MediaPipe WASM before production build.')
