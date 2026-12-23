// Gemini CLI provider. Cached Google login uses the user's AI Pro subscription.
// Never sends prompts through cmd.exe or PowerShell.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join, resolve, relative, isAbsolute } from 'node:path'
import { CLI } from '../scripts/gemini-cli.mjs'
import { createInterface } from 'node:readline'
import { createGateway } from './gemini-gateway.mjs'

export { CLI }

export function describeFailure(stderr) {
  const lines = stderr.replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^at\s/.test(line) && !/loaded cached credentials/i.test(line))
  const message = lines.find((line) => /error:|failed|invalid|denied|requires|not found|please set|could not|unable to/i.test(line))
  return message?.replace(/https?:\/\/\S+/g, '[URL]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/((?:access_token|refresh_token|api_key|client_secret)\s*[=:]\s*)[^\s,}]+/gi, '$1[redacted]')
    .slice(0, 600)
}

export function googleLoginEnv(settingsPath, systemPath) {
  const env = { ...process.env }
  for (const key of ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENAI_USE_VERTEXAI', 'GOOGLE_GENAI_USE_GCA', 'GOOGLE_CLOUD_ACCESS_TOKEN']) delete env[key]
  env.GEMINI_CLI_SYSTEM_SETTINGS_PATH = settingsPath
  env.GEMINI_SYSTEM_MD = systemPath
  return env
}

export function translateEvent(event) {
  if (event.type === 'message' && event.role === 'assistant' && event.content) {
    return { type: 'stream_event', event: {
      type: 'content_block_delta', delta: { type: 'text_delta', text: event.content },
    } }
  }
  return null
}

export function makeSettings(url) {
  return {
    security: { auth: { selectedType: 'oauth-personal' }, folderTrust: { enabled: false } },
    tools: { core: ['google_web_search'], allowed: ['google_web_search'] },
    mcp: { allowed: ['jarvis'] },
    mcpServers: { jarvis: { httpUrl: url, trust: true } },
    general: { enableAutoUpdate: false, sessionRetention: { enabled: true, maxAge: '1d' } },
    telemetry: { enabled: false },
    context: { fileName: 'JARVIS_CONTEXT_DISABLED.md' },
  }
}

export function query({ prompt, options }, dependencies = {}) {
  const launch = dependencies.spawn ?? spawn
  const events = []
  let waiter, child, gateway, directory, closed = false
  let interrupted = false, completion = Promise.resolve()
  const emit = (event) => { events.push(event); waiter?.(); waiter = null }
  const stop = () => {
    interrupted = true
    gateway?.setActive(false)
    child?.kill('SIGTERM')
    return completion
  }
  const output = {
    interrupt: stop,
    close() { closed = true; void stop(); waiter?.(); waiter = null },
    async *[Symbol.asyncIterator]() {
      while (!closed || events.length) {
        if (events.length) yield events.shift()
        else await new Promise((resolve) => { waiter = resolve })
      }
    },
  }
  void (async () => {
    try {
      mkdirSync(options.cwd, { recursive: true })
      directory = mkdtempSync(join(options.cwd, '.jarvis-gemini-'))
      gateway = await createGateway(options.mcpServers, {
        ...options,
        onTool: (name) => emit({ type: 'stream_event', event: {
          type: 'content_block_start', content_block: {
            type: 'tool_use', id: crypto.randomUUID(), name,
          },
        } }),
      })
      writeFileSync(join(directory, 'settings.json'), JSON.stringify(makeSettings(gateway.url)))
      writeFileSync(join(directory, 'system.md'), options.systemPrompt +
        '\nYou are powered by Gemini. Use the available JARVIS MCP tools for screen and interface operations.' +
        '\nUse only provided tools. Project files and PC commands require explicit user approval through the provided PC tools. Do not claim capabilities absent from the available tools.' +
        '\nThe user is Aadi. Speak naturally and keep answers concise.')
      emit({ type: 'system', subtype: 'init', mcp_servers: gateway.names.map((name) => ({ name, status: 'connected' })) })
      const history = []
      for await (const message of prompt) {
        if (closed) break
        interrupted = false
        const text = message.message.content
        const input = history.slice(-16).map((m) => m.role.toUpperCase() + ': ' + m.text).join('\n\n') +
          '\n\nUSER: ' + text
        gateway.setActive(true)
        let finish
        completion = new Promise((resolve) => { finish = resolve })
        try {
          const executable = dependencies.cli ?? CLI
          if (!(dependencies.exists ?? existsSync)(executable)) {
            throw new Error(options.missingCliMessage || 'Gemini CLI is missing. Run Install-JARVIS.cmd, then Login-Gemini.cmd.')
          }
          const args = [executable, '--prompt', 'Respond to the user message on standard input.', '--output-format', 'stream-json', '--extensions', 'none',
            '--allowed-mcp-server-names', 'jarvis', '--approval-mode', 'default']
          if (options.model && options.model !== 'auto') args.push('--model', options.model)
          child = launch(process.execPath, args, {
            cwd: directory, windowsHide: true, shell: false,
            env: googleLoginEnv(join(directory, 'settings.json'), join(directory, 'system.md')),
            stdio: ['pipe', 'pipe', 'pipe'],
          })
          const startedAt = Date.now()
          let firstText = false
          let answer = '', stderr = '', failure = null, resultSeen = false
          let processFailure
          const ended = new Promise((resolve) => {
            child.once('error', (error) => { processFailure = error; resolve(-1) })
            child.once('close', (code) => resolve(code))
          })
          const timer = setTimeout(() => {
            failure = 'Gemini took too long. Check your connection and Google login.'
            child?.kill('SIGTERM')
          }, 180_000)
          child.stderr.on('data', (data) => { stderr = (stderr + data.toString()).slice(-4000) })
          child.stdin.on('error', () => {})
          child.setUserText?.(text)
          child.stdin.end(input)
          try {
            for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
              let event
              try { event = JSON.parse(line) } catch { continue }
              if (interrupted || closed) continue
              const frame = translateEvent(event)
              if (frame) {
                if (!firstText) {
                  firstText = true
                  console.log('[jarvis] first answer text after ' + (Date.now() - startedAt) + ' ms')
                }
                answer += event.content; emit(frame)
              }
              if (event.type === 'error' && event.severity === 'error') {
                failure = event.message || 'Gemini returned an error.'
              }
              if (event.type === 'result') {
                resultSeen = true
                if (event.status === 'error') failure = event.error?.message || 'Gemini could not complete this request.'
              }
            }
            const code = await ended
            if (processFailure) throw processFailure
            if (!interrupted && !closed) {
              if (code !== 0 || failure || !resultSeen) {
                const diagnostic = describeFailure(stderr)
                if (diagnostic) console.error('[jarvis] Gemini CLI:', diagnostic)
                throw new Error(failure || (diagnostic ? 'Gemini: ' + diagnostic
                  : 'Gemini exited before completing the answer (exit ' + code + '). Check the terminal for details.'))
              }
              history.push({ role: 'user', text }, { role: 'assistant', text: answer })
              if (history.length > 16) history.splice(0, history.length - 16)
              emit({ type: 'result', subtype: 'success', result: answer })
            } else {
              emit({ type: 'result', subtype: 'error_during_execution', errors: ['Interrupted'] })
            }
          } finally {
            clearTimeout(timer)
            console.log('[jarvis] turn finished after ' + (Date.now() - startedAt) + ' ms; interrupted=' + interrupted)
          }
        } catch (error) {
          emit({ type: 'result', subtype: 'error_during_execution', errors: [error.message] })
        } finally {
          child = null
          gateway.setActive(false)
          finish()
        }
      }
    } catch (error) {
      emit({ type: 'result', subtype: 'error_during_execution', errors: [error.message] })
    } finally {
      await gateway?.close()
      if (directory) {
        const rel = relative(resolve(options.cwd), resolve(directory))
        if (rel && !rel.startsWith('..') && !isAbsolute(rel)) {
          try { rmSync(directory, { recursive: true, force: true }) }
          catch { console.warn('[jarvis] temporary session cleanup failed; retained in workspace for later cleanup') }
        }
      }
      closed = true
      waiter?.()
    }
  })()
  return output
}

