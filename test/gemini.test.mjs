import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough, Readable } from 'node:stream'
import { createGateway } from '../bridge/gemini-gateway.mjs'
import { query, describeFailure, googleLoginEnv } from '../bridge/gemini.mjs'

test('Successful cached login is not classified as an authentication failure', () => {
  assert.equal(describeFailure('Loaded cached credentials.\n'), undefined)
  assert.equal(describeFailure('Loaded cached credentials.\nError: MCP connection failed\n    at authHandler (file.js:1)'), 'Error: MCP connection failed')
})
test('Diagnostic errors redact credentials and OAuth URLs', () => {
  const diagnostic = describeFailure('Error: request failed access_token=secret Bearer secret https://example.com/?code=secret')
  assert.equal(diagnostic.includes('secret'), false)
})
test('Google login does not inherit API or Vertex selection', () => {
  const env = googleLoginEnv('settings.json', 'system.md')
  assert.equal(env.GEMINI_API_KEY, undefined)
  assert.equal(env.GOOGLE_GENAI_USE_VERTEXAI, undefined)
  assert.equal(env.GEMINI_CLI_SYSTEM_SETTINGS_PATH, 'settings.json')
})


test('Interrupt discards late text and the next question still completes', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'jarvis-test-'))
  let started, starts = 0
  const firstStarted = new Promise((resolve) => { started = resolve })
  const fakeSpawn = () => {
    const child = new EventEmitter()
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough()
    const number = ++starts
    child.kill = () => {
      child.stdout.end(JSON.stringify({ type: 'message', role: 'assistant', content: 'STALE' }) + '\n')
      setImmediate(() => child.emit('close', 1))
      return true
    }
    child.stdin.resume()
    child.stdin.on('finish', () => {
      if (number === 1) started()
      else setImmediate(() => {
        child.stdout.end(JSON.stringify({ type: 'message', role: 'assistant', content: 'Fresh answer.' }) +
          '\n' + JSON.stringify({ type: 'result', status: 'success' }) + '\n')
        child.emit('close', 0)
      })
    })
    return child
  }
  async function* input() {
    yield { message: { content: 'old question' } }
    yield { message: { content: 'new question' } }
  }
  const session = query({ prompt: input(), options: {
    cwd, mcpServers: {}, systemPrompt: 'JARVIS',
  } }, { spawn: fakeSpawn, cli: 'fake.mjs', exists: () => true })
  try {
    const frames = []
    const collecting = (async () => { for await (const event of session) frames.push(event) })()
    await firstStarted
    await session.interrupt()
    await collecting
    const spoken = frames.filter((f) => f.type === 'stream_event').map((f) => f.event.delta?.text).join('')
    assert.equal(spoken, 'Fresh answer.')
    assert.equal(frames.filter((f) => f.type === 'result').length, 2)
    assert.equal(frames.at(-1).subtype, 'success')
  } finally { session.close(); rmSync(cwd, { recursive: true, force: true }) }
})


const definition = { type: 'jarvis-tools', tools: [{
  name: 'paint', description: 'Change the screen', inputSchema: { type: 'object' },
  handler: async (input) => ({ content: [{ type: 'text', text: input.colour }] }),
}] }

test('MCP gateway rejects other origins and paths, and gates every tool call', async () => {
  let permitted = false, calls = 0
  // Exercise the real HTTP handler through an in-memory transport. The
  // separate upstream bridge-network tests cover real socket binding.
  let handler
  const fakeServer = new EventEmitter()
  fakeServer.address = () => ({ port: 8788 })
  fakeServer.listen = (_port, _host, ready) => ready()
  fakeServer.closeAllConnections = () => {}
  fakeServer.close = (done) => done()
  const fetch = (url, options = {}) => new Promise((resolve, reject) => {
    const address = new URL(url)
    const request = Readable.from(options.body ? [Buffer.from(options.body)] : [])
    request.url = address.pathname
    request.method = options.method ?? 'GET'
    request.headers = Object.fromEntries(new Headers(options.headers))
    request.headers.host = address.host
    let status = 200, headers = {}
    const response = {
      writeHead(code, values = {}) { status = code; headers = values; return this },
      end(body) { resolve(new Response(body ?? null, { status, headers })); return this },
    }
    Promise.resolve(handler(request, response)).catch(reject)
  })
  const gateway = await createGateway({ screen: definition }, {
    createServer: (callback) => { handler = callback; return fakeServer },
    canUseTool: async () => ({ behavior: permitted ? 'allow' : 'deny', message: 'Blocked' }),
    onTool: () => { calls++ },
  })
  const request = async (method, params = {}) => {
    const response = await fetch(gateway.url, { method: 'POST',
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    return response.json()
  }
  try {
    const init = await request('initialize', { protocolVersion: '2025-03-26' })
    assert.equal(init.result.protocolVersion, '2025-03-26')
    assert.equal((await request('tools/list')).result.tools[0].name, 'screen__paint')
    const call = () => request('tools/call', { name: 'screen__paint', arguments: { colour: 'blue' } })
    assert.equal((await call()).result.isError, true)
    gateway.setActive(true)
    assert.equal((await call()).result.isError, true)
    assert.equal(calls, 0)
    permitted = true
    assert.equal((await call()).result.content[0].text, 'blue')
    assert.equal(calls, 1)
    gateway.setActive(false)
    assert.equal((await call()).result.isError, true)
    assert.equal((await fetch(gateway.url, { method: 'POST', headers: { Origin: 'https://example.com' } })).status, 403)
    assert.equal((await fetch(gateway.url + 'wrong', { method: 'POST' })).status, 403)
    assert.equal((await fetch(gateway.url)).status, 405)
  } finally { await gateway.close() }
})

test('Gemini provider streams answers, carries conversation, and never invokes a shell', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'jarvis-test-'))
  const launches = []
  const fakeSpawn = (command, args, options) => {
    const child = new EventEmitter()
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough()
    child.kill = () => { child.stdout.end(); setImmediate(() => child.emit('close', 1)) }
    let input = ''
    child.stdin.on('data', (chunk) => { input += chunk })
    child.stdin.on('finish', () => {
      launches.push({ command, args, options, input,
        settings: JSON.parse(readFileSync(options.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH, 'utf8')) })
      setImmediate(() => {
        // Split a JSON line across chunks, as an actual process pipe does.
        const data = JSON.stringify({ type: 'message', role: 'assistant', content: 'Hello, Aadi.' }) + '\n' +
          JSON.stringify({ type: 'result', status: 'success' }) + '\n'
        child.stdout.write(data.slice(0, 20)); child.stdout.end(data.slice(20))
        child.emit('close', 0)
      })
    })
    return child
  }
  async function* input() {
    yield { message: { content: 'hello & $(no-command)' } }
    yield { message: { content: 'what did I say?' } }
  }
  try {
    const frames = []
    for await (const event of query({ prompt: input(), options: {
      cwd, mcpServers: { screen: definition }, systemPrompt: 'You are JARVIS.', model: 'auto',
    } }, { spawn: fakeSpawn, cli: 'fake.mjs', exists: () => true })) frames.push(event)
    assert.equal(launches.length, 2)
    assert.equal(launches[0].options.shell, false)
    assert.equal(launches[0].args.includes('hello & $(no-command)'), false)
    assert.match(launches[0].input, /hello & \$\(no-command\)/)
    assert.match(launches[1].input, /ASSISTANT: Hello, Aadi\./)
    assert.equal(launches[0].settings.security.auth.selectedType, 'oauth-personal')
    assert.deepEqual(launches[0].settings.tools.core, ['google_web_search'])
    assert.equal(launches[0].options.env.GEMINI_API_KEY, undefined)
    assert.equal(launches[0].options.env.GOOGLE_GENAI_USE_VERTEXAI, undefined)
    assert.equal(launches[0].args.includes('--prompt'), true)
    assert.equal(frames.filter((f) => f.type === 'result' && f.subtype === 'success').length, 2)
    assert.equal(frames.filter((f) => f.type === 'stream_event').length, 2)
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})

test('Missing CLI produces a useful error instead of a silent response', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'jarvis-test-'))
  async function* input() { yield { message: { content: 'hello' } } }
  try {
    const frames = []
    for await (const event of query({ prompt: input(), options: {
      cwd, mcpServers: {}, systemPrompt: 'JARVIS',
    } }, { exists: () => false })) frames.push(event)
    assert.match(frames.find((f) => f.type === 'result').errors.join(' '), /Install-JARVIS/)
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})

