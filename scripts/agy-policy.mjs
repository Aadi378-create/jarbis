import { pathToFileURL } from 'node:url'

export function gateTool(name) {
  // MCP access is limited to the JARVIS gateway. The gateway applies the
  // original argument-aware policy again before invoking any handler.
  if (/^(mcp:jarvis:|mcp_jarvis_|mcp__jarvis__)/.test(name)) {
    return { decision: 'auto_approve' }
  }
  if (name === 'search_web') return { decision: 'allow' }
  return { decision: 'deny', reason: 'This voice session only permits JARVIS tools and web search.' }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let data = ''
    for await (const chunk of process.stdin) data += chunk
    const input = JSON.parse(data)
    console.log(JSON.stringify(gateTool(input.toolCall?.name ?? '')))
  } catch {
    console.log(JSON.stringify({ decision: 'deny', reason: 'Unrecognized tool request.' }))
  }
}

