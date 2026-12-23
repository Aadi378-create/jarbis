import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { mapAgyEvent, createAgySpawner, makeAgyWorkspace, query } from '../bridge/antigravity.mjs'
import { gateTool } from '../scripts/agy-policy.mjs'

test('A full mocked Antigravity conversation reaches the JARVIS voice stream', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'jarvis-agy-'))
  async function* input() { yield { message: { content: 'Can you hear me?' } } }
  const fakeSpawn = () => {
    const child = new EventEmitter()
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough()
    child.stdin.resume()
    child.kill = () => true
    child.stdin.once('finish', () => setImmediate(() => {
      child.stdout.end(JSON.stringify({ event: 'step_update', step_update: {
        step_type: 'agent_response', text_delta: 'Yes, sir.',
      } }) + '\n' + JSON.stringify({ event: 'result', result: {
        status: 'SUCCESS', response: 'Yes, sir.',
      } }) + '\n')
      child.emit('close', 0)
    }))
    return child
  }
  try {
    const frames = []
    for await (const frame of query({ prompt: input(), options: {
      cwd, systemPrompt: 'You are JARVIS.', mcpServers: {},
    } }, { spawn: fakeSpawn, cli: 'fake-agy.exe', exists: () => true, persistent: false })) frames.push(frame)
    assert.equal(frames.find((frame) => frame.type === 'stream_event').event.delta.text, 'Yes, sir.')
    assert.equal(frames.at(-1).subtype, 'success')
    assert.equal(frames.at(-1).result, 'Yes, sir.')
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})


test('Antigravity text deltas stream once and the terminal result supplies only missing text', () => {
  const state = { text: '' }
  assert.equal(mapAgyEvent({ event: 'step_update', step_update: {
    step_type: 'agent_response', text_delta: 'Hello',
  } }, state)[0].content, 'Hello')
  const result = mapAgyEvent({ event: 'result', result: { status: 'SUCCESS', response: 'Hello, Aadi.' } }, state)
  assert.equal(result[0].content, ', Aadi.')
  assert.equal(result[1].status, 'success')
  assert.equal(mapAgyEvent({ event: 'result', result: { status: 'SUCCESS', response: state.text } }, state).length, 1)
})

test('Antigravity result failures are propagated accurately', () => {
  const [failure] = mapAgyEvent({ event: 'result', result: { status: 'ERROR', error: 'authentication required' } })
  assert.equal(failure.status, 'error')
  assert.equal(failure.error.message, 'authentication required')
})

test('Voice hook permits only the local gateway and search', () => {
  for (const name of ['run_command', 'write_to_file', 'view_file', 'mcp:mailer:send', 'mcp:other:list']) {
    assert.equal(gateTool(name).decision, 'deny')
  }
  assert.equal(gateTool('mcp:jarvis:jarvis_ui__ui_theme').decision, 'auto_approve')
  assert.equal(gateTool('search_web').decision, 'allow')
})

test('Workspace connects the supported Streamable HTTP property and installs the gate', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'jarvis-agy-'))
  try {
    makeAgyWorkspace(cwd, 'http://127.0.0.1:8788/token')
    const config = JSON.parse(readFileSync(join(cwd, '.agents', 'mcp_config.json'), 'utf8'))
    assert.equal(config.mcpServers.jarvis.serverUrl, 'http://127.0.0.1:8788/token')
    assert.equal(config.mcpServers.jarvis.httpUrl, undefined)
    const hooks = JSON.parse(readFileSync(join(cwd, '.agents', 'hooks.json'), 'utf8'))
    assert.equal(hooks['jarvis-tool-gate'].PreToolUse[0].matcher, '*')
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})

test('Native Antigravity launch uses documented NDJSON input and never a shell', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'jarvis-agy-'))
  try {
    const { writeFileSync } = await import('node:fs')
    writeFileSync(join(cwd, 'settings.json'), JSON.stringify({
      mcpServers: { jarvis: { httpUrl: 'http://127.0.0.1:8788/token' } },
    }))
    writeFileSync(join(cwd, 'system.md'), 'You are JARVIS.')
    let invocation, sent = ''
    const fakeSpawn = (command, args, options) => {
      invocation = { command, args, options }
      const child = new EventEmitter()
      child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough()
      child.stdin.on('data', (chunk) => { sent += chunk })
      child.kill = () => true
      return child
    }
    const child = createAgySpawner(fakeSpawn)('node', ['agy.exe', '--prompt', 'ignored'], {
      cwd, shell: false, env: {
        GEMINI_CLI_SYSTEM_SETTINGS_PATH: join(cwd, 'settings.json'),
        GEMINI_SYSTEM_MD: join(cwd, 'system.md'),
      },
    })
    child.stdin.end('USER: hello')
    await new Promise((resolve) => child.stdin.once('finish', resolve))
    assert.equal(invocation.command, 'agy.exe')
    assert.equal(invocation.args.includes('--input-format'), true)
    assert.equal(invocation.args[invocation.args.indexOf('--effort') + 1], process.env.JARVIS_EFFORT || 'low')
    assert.equal(invocation.args.includes('--dangerously-skip-permissions'), false)
    assert.equal(invocation.options.shell, false)
    assert.equal(invocation.options.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH, undefined)
    const message = JSON.parse(sent)
    assert.equal(message.event, 'user')
    assert.match(message.message.content, /You are JARVIS/)
    assert.match(message.message.content, /USER: hello/)
  } finally { rmSync(cwd, { recursive: true, force: true }) }
})

