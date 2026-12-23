import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Each voice turn gets a short-lived stream facade; the native agent stays
// alive behind it. Interrupts kill that agent; the next turn starts a new one.
export function createPersistentSpawner(launch, helpers) {
  let live = null
  function finish(record, code = 0, error) {
    const slot = record.slot
    if (!slot) return
    record.slot = null
    slot.stdout.end(); slot.stderr.end()
    queueMicrotask(() => { if (error) slot.emit('error', error); slot.emit('close', code) })
  }
  function consume(record, line) {
    let event
    try { event = JSON.parse(line) } catch { return }
    const slot = record.slot
    if (!slot) return
    for (const frame of helpers.mapAgyEvent(event, slot.state)) {
      slot.stdout.write(JSON.stringify(frame) + '\n')
    }
    if (event.event === 'result') {
      record.used = true
      finish(record)
    }
  }
  const spawner = (_node, originalArgs, options) => {
    let record = live
    if (!record) {
      const config = JSON.parse(readFileSync(options.env.GEMINI_CLI_SYSTEM_SETTINGS_PATH, 'utf8'))
      const persona = readFileSync(options.env.GEMINI_SYSTEM_MD, 'utf8')
      helpers.makeAgyWorkspace(options.cwd, config.mcpServers.jarvis.httpUrl)
      const env = { ...options.env }
      delete env.GEMINI_CLI_SYSTEM_SETTINGS_PATH; delete env.GEMINI_SYSTEM_MD
      const args = ['--effort', process.env.JARVIS_EFFORT || 'low',
        '--input-format', 'stream-json', '--output-format', 'stream-json',
        '--disable-slash-commands', '--log-file', join(options.cwd, 'antigravity.log')]
      const model = originalArgs.indexOf('--model')
      if (model >= 0) args.push('--model', originalArgs[model + 1])
      const child = launch(originalArgs[0], args, { ...options, env })
      record = { child, persona, slot: null, buffer: '', used: false }
      live = record
      child.stdout.on('data', (chunk) => {
        record.buffer += chunk.toString()
        let at
        while ((at = record.buffer.indexOf('\n')) >= 0) {
          const line = record.buffer.slice(0, at)
          record.buffer = record.buffer.slice(at + 1)
          consume(record, line)
        }
      })
      child.stderr.on('data', (chunk) => record.slot?.stderr.write(chunk))
      child.stdin.on('error', () => {})
      child.once('error', (error) => {
        if (live === record) live = null
        finish(record, 1, error)
      })
      child.once('close', (code) => {
        if (record.buffer.trim()) consume(record, record.buffer)
        if (live === record) live = null
        finish(record, code ?? 1)
      })
    }
    if (record.slot) throw new Error('The previous agent turn is still running.')
    const slot = new EventEmitter()
    slot.stdout = new PassThrough(); slot.stderr = new PassThrough(); slot.stdin = new PassThrough()
    slot.state = { text: '' }
    slot.setUserText = (text) => { slot.userText = text }
    record.slot = slot
    let input = ''
    slot.stdin.on('data', (chunk) => { input += chunk })
    slot.stdin.once('finish', () => {
      if (record.slot !== slot) return
      const content = record.used ? (slot.userText ?? input) : record.persona + '\n\n' + input
      record.child.stdin.write(JSON.stringify({ event: 'user', message: { content } }) + '\n')
    })
    slot.kill = (signal) => {
      if (live === record) live = null
      record.child.kill(signal)
      finish(record, 1)
      return true
    }
    return slot
  }
  spawner.close = () => {
    const record = live
    live = null
    if (record) { record.child.stdin.end(); record.child.kill(); finish(record, 1) }
  }
  return spawner
}

