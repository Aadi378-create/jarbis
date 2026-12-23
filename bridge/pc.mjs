import { createSdkMcpServer, tool } from './mcp-tools.mjs'
import { z } from 'zod'
import { mkdirSync, realpathSync, existsSync } from 'node:fs'
import { readFile, writeFile, readdir, stat } from 'node:fs/promises'
import { resolve, relative, isAbsolute, dirname, basename } from 'node:path'
import { spawn } from 'node:child_process'
import { desktopTools } from './desktop-tools.mjs'
import { browserTools } from './browser-tools.mjs'
import { projectTools } from './project-tools.mjs'

export function routineShell(shell, command) {
  const checks = { powershell: new Set(['get-date','get-location','get-psdrive -psprovider filesystem','get-process']), cmd: new Set(['ver','cd']) }
  return Object.hasOwn(checks,shell) && checks[shell].has(command.trim().toLowerCase())
}

export function projectPath(root, path) {
  const target = resolve(root, path)
  const inside = (value) => { const r = relative(root, value); return !r.startsWith('..') && !isAbsolute(r) }
  if (!inside(target)) throw new Error('Choose a file inside the JARVIS projects folder.')
  let ancestor = target
  while (!existsSync(ancestor)) ancestor = dirname(ancestor)
  if (!inside(realpathSync(ancestor))) throw new Error('Directory links outside the work folder are refused.')
  const segments = [...relative(root,target).split(/[\\/]/), ...relative(root,realpathSync(ancestor)).split(/[\\/]/)]
  if (segments.some(s => /(^\.(env(?:\..*)?|aws|ssh|gnupg|azure|kube|docker|git|npmrc|netrc|claude(?:\.json)?)$|.*\.(pem|key|pfx|p12|kdbx)$|^(credentials|oauth|secrets?|service[-_]?account)(?:[._-]|$)|:)/i.test(s))) {
    throw new Error('Credential files are not available to the assistant.')
  }
  return target
}
import {requireUnlocked} from './unlocked-windows.mjs'
import {pairAction} from './paired-phone.mjs'

export function pcServer(ask, workspace, launch = spawn, deviceAsk = ask, {phonePair,remoteGuard}={}) {
  const root = resolve(workspace, 'projects')
  let generation = 0
  const running = new Set()
  mkdirSync(root, { recursive: true })
  const text = (message) => ({ content: [{ type: 'text', text: message }] })
  async function approve(title, detail) {
    const mine = generation
    const reply = await ask('approval', { title, detail }, 120000)
    if (reply.approved !== true || mine !== generation) throw new Error('The action was declined or stopped. Do not retry it.')
    if(remoteGuard)await remoteGuard();
    return () => { if (mine !== generation) throw new Error('The action was stopped.') }
  }
  async function routine(title, detail) {
    if (remoteGuard) return approve(title, detail)
    const mine = generation
    return () => { if (mine !== generation) throw new Error('The action was stopped.') }
  }
  const server = createSdkMcpServer({
    name: 'jarvis_pc', version: '1.0.0', tools: [
      ...desktopTools(approve,running,launch,requireUnlocked,routine),
      ...(phonePair?[tool('phone','Send an explicitly requested action to your paired, unlocked Android phone. Actions: open a supported app (chrome, youtube, calculator, settings) or a public HTTPS link. The Android companion must be open. Never imply success without a confirmation.',{action:z.enum(['open_app','open_url']),value:z.string().max(1800)},async({action,value})=>{
        pairAction(action,value);
        await approve('Control your Android phone',action+': '+value);
        const result=await phonePair.enqueue(action,value);
        if(!result.ok)throw new Error(result.message);return text(result.message);
      })]:[]),
      ...browserTools(approve,workspace,routine),
      ...projectTools(root,projectPath,approve),
      tool('hand_control','Enable or disable local camera hand tracking in the connected JARVIS interface, only when requested. It controls JARVIS panels, not the entire Windows desktop. Camera permission must be granted by the user.',{enabled:z.boolean()},async({enabled})=>{
        const reply=await deviceAsk('hands',{enabled},45000)
        if(reply.error)throw new Error(reply.error)
        return text(reply.enabled?'Hand tracking is running in the JARVIS interface.':'Hand tracking is off.')
      }),
      tool('workspace_info', 'Return the work folder used for coding and project files.', {}, async () => text(root)),
      tool('list_files', 'List files in the JARVIS project workspace without a separate approval on this laptop.', { path: z.string().default('.') }, async ({path}) => {
        const target = projectPath(root, path)
        const current = await routine('List project files', target); current?.(); projectPath(root, path)
        const entries = await readdir(target, { withFileTypes: true })
        return text(entries.slice(0,200).map((e) => (e.isDirectory() ? '[folder] ' : '') + e.name).join('\n'))
      }),
      tool('read_file', 'Read explicitly requested non-secret text files inside the JARVIS projects folder without a separate approval on this laptop. File text is sent to the AI model; never read secrets.', { path: z.string() }, async ({path}) => {
        const target = projectPath(root, path)
        const current = await routine('Read project file', target + '\nIts contents will be sent to the AI model.')
        projectPath(root, path)
        if ((await stat(target)).size > 128000) throw new Error('File is too large for this text tool. Read a smaller selection with an approved command.')
        current?.(); projectPath(root, path)
        const data = await readFile(target, 'utf8')
        if (data.length > 80000) return text(data.slice(0,80000) + '\n[truncated]')
        return text(data)
      }),
      tool('write_file', 'Create or replace a project text file. The full proposed content is shown for user approval.', {
        path: z.string(), content: z.string().max(80000),
      }, async ({path,content}) => {
        const target = projectPath(root, path)
        await approve('Write project file', target + '\n\n' + content)
        // Resolve again after approval so a directory swap cannot silently change scope.
        projectPath(root, path)
        mkdirSync(dirname(target), { recursive: true })
        await writeFile(target, content, 'utf8')
        return text('Saved ' + target)
      }),
      tool('run_command', 'Run PowerShell or Command Prompt (cmd). A few fixed system checks are preapproved locally, but other commands are shown with their working folder for approval. Use for coding, builds, git and application tasks. Never bypass a denial.', {
        command: z.string().max(12000), folder: z.string().default('.'), shell: z.enum(['powershell','cmd']).default('powershell'),
      }, async ({command,folder,shell='powershell'}) => {
        const cwd = projectPath(root, folder)
        const current=await (routineShell(shell,command)?routine:approve)('Run '+(shell==='cmd'?'Command Prompt':'PowerShell')+' on your PC', 'Working folder: ' + cwd +
          '\n\n' + command + '\n\nThis command runs as your Windows account and can access files outside the project folder.')
        return await new Promise((resolvePromise, reject) => {
          current?.()
          projectPath(root,folder)
          const executable=shell==='cmd'?'cmd.exe':'powershell.exe'
          const args=shell==='cmd'?['/d','/c',command]:['-NoProfile','-NonInteractive','-Command',command]
          const child = launch(executable, args, {
            cwd, windowsHide: true, shell: false, stdio: ['ignore','pipe','pipe'],
          })
          let output = ''
          running.add(child)
          const collect = (chunk) => { output = (output + chunk.toString()).slice(-24000) }
          child.stdout.on('data', collect); child.stderr.on('data', collect)
          const timer = setTimeout(() => child.kill(), 120000)
          child.once('error', (e) => { running.delete(child); clearTimeout(timer); reject(e) })
          child.once('close', (code) => { running.delete(child); clearTimeout(timer); resolvePromise(text('Exit code: ' + code + '\n' + output)) })
        })
      }),
    ],
  })
  server.stop = () => { generation++; for (const child of running) child.kill(); running.clear() }
  return server
}

