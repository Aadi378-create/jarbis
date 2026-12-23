import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {previewFile,previewServer} from '../bridge/project-preview.mjs'
test('Project previews serve static app assets and reject traversal and sensitive files',async()=>{
 const root=mkdtempSync(join(tmpdir(),'jarvis-preview-'));mkdirSync(join(root,'demo'))
 writeFileSync(join(root,'demo','index.html'),'<h1>Demo</h1>');writeFileSync(join(root,'demo','secret.js'),'secret');writeFileSync(join(root,'demo','settings.json'),'secret')
 assert.match((await previewFile(root,'/demo/')).file,/index.html$/)
 for(const path of ['/../outside.html','/demo/%2e%2e/outside.js','/demo/secret.js','/demo/settings.json','/demo/%5c..%5csecret.js','/demo/%ZZ'])await assert.rejects(previewFile(root,path))
 const server=previewServer(root);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try{const url='http://127.0.0.1:'+server.address().port;const r=await fetch(url+'/demo/');assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/connect-src 'self'/);assert.match(await r.text(),/Demo/);assert.equal((await fetch(url+'/demo/',{method:'POST'})).status,405);assert.equal((await fetch(url+'/demo/settings.json')).status,404)}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})
