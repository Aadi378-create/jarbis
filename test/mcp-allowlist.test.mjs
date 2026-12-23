import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeSettings } from '../bridge/gemini.mjs'

test('Gemini can connect only to the conversation-local JARVIS MCP endpoint', () => {
  const config = makeSettings('http://127.0.0.1:8788/test-token')
  assert.deepEqual(config.mcp.allowed, ['jarvis'])
  assert.deepEqual(Object.keys(config.mcpServers), ['jarvis'])
  assert.equal(config.mcpServers.jarvis.httpUrl, 'http://127.0.0.1:8788/test-token')
})

test('Gemini native tools are limited to Google search', () => {
  const config = makeSettings('http://127.0.0.1:8788/test-token')
  assert.deepEqual(config.tools.core, ['google_web_search'])
  assert.deepEqual(config.tools.allowed, ['google_web_search'])
  assert.equal(config.security.auth.selectedType, 'oauth-personal')
})

