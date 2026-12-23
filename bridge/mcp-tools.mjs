// Small, provider-neutral tool definitions for the Gemini MCP gateway.
import { z } from 'zod'

export function tool(name, description, shape, handler) {
  const schema = z.object(shape)
  return {
    name, description, handler,
    inputSchema: z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }),
    parse: (input) => schema.parse(input),
  }
}

export function createSdkMcpServer(definition) {
  return { type: 'jarvis-tools', ...definition }
}
