import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'

// A per-conversation, loopback-only MCP endpoint. Tools still pass through the
// original JARVIS gate; trusting this endpoint does not bypass that gate.
export async function createGateway(servers, options = {}) {
  const tools = new Map()
  for (const [serverName, definition] of Object.entries(servers)) {
    if (definition.type !== 'jarvis-tools') continue
    for (const tool of definition.tools) {
      tools.set(serverName + '__' + tool.name, {
        ...tool, originalName: 'mcp__' + serverName + '__' + tool.name,
      })
    }
  }
  const token = randomBytes(32).toString('hex')
  let active = false
  const fail = (message) => ({ isError: true, content: [{ type: 'text', text: message }] })
  const server = (options.createServer ?? createServer)(async (req, res) => {
    if (req.url !== '/' + token || req.headers.origin ||
        req.headers.host !== '127.0.0.1:' + server.address().port) {
      res.writeHead(403).end(); return
    }
    if (req.method !== 'POST') { res.writeHead(405).end(); return }
    let id = null
    const reply = (body) => {
      if (!res.destroyed) res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    }
    try {
      let raw = ''
      for await (const chunk of req) {
        raw += chunk
        if (Buffer.byteLength(raw) > 1024 * 1024) { res.writeHead(413).end(); return }
      }
      const msg = JSON.parse(raw)
      id = msg.id
      if (id === undefined) { res.writeHead(202).end(); return }
      let result
      if (msg.method === 'initialize') {
        result = {
          protocolVersion: msg.params?.protocolVersion || '2025-03-26',
          capabilities: { tools: {} },
          serverInfo: { name: 'jarvis', version: '1.0.0' },
          instructions: 'JARVIS screen, interface and camera tools. Only report completed actions.',
        }
      } else if (msg.method === 'ping') {
        result = {}
      } else if (msg.method === 'tools/list') {
        result = { tools: [...tools].map(([name, t]) => ({
          name, description: t.description, inputSchema: t.inputSchema,
          _meta: { 'antigravity/alwaysLoad': true },
        })) }
      } else if (msg.method === 'tools/call') {
        const entry = tools.get(msg.params?.name)
        if (!entry) result = fail('Unknown JARVIS tool.')
        else if (!active) result = fail('This conversation turn has ended.')
        else {
          const input = msg.params.arguments ?? {}
          let denied
          for (const rule of options.hooks?.PreToolUse ?? []) {
            for (const hook of rule.hooks ?? []) {
              const output = await hook({ tool_name: entry.originalName, tool_input: input })
              if (output?.hookSpecificOutput?.permissionDecision === 'deny') {
                denied = output.hookSpecificOutput.permissionDecisionReason || 'Blocked by JARVIS policy.'
              }
            }
          }
          const permission = await options.canUseTool?.(entry.originalName)
          if (permission?.behavior === 'deny') denied = permission.message
          if (denied) result = fail(denied)
          else if (!active) result = fail('This conversation turn has ended.')
          else {
            options.onTool?.(entry.originalName)
            result = await entry.handler(entry.parse ? entry.parse(input) : input)
          }
        }
      } else {
        reply({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
        return
      }
      reply({ jsonrpc: '2.0', id, result })
    } catch (error) {
      reply({ jsonrpc: '2.0', id, error: { code: -32603, message: error.message } })
    }
  })
  server.requestTimeout = 30_000
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return {
    url: 'http://127.0.0.1:' + server.address().port + '/' + token,
    names: Object.keys(servers).filter((key) => servers[key].type === 'jarvis-tools'),
    setActive: (value) => { active = value },
    close: async () => {
      active = false
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

