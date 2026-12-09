import { createInterface } from 'node:readline'

const marker = process.env.MCP_FIXTURE_MARKER ?? 'fixture'
const identity = () => ({ marker, cwd: process.cwd(), pid: process.pid })
function result(request) {
  switch (request.method) {
    case 'initialize': return { protocolVersion: request.params.protocolVersion, capabilities: { tools: {}, resources: {} }, serverInfo: { name: 'project-mcp-test', version: '1.0.0' }, instructions: `Workspace fixture: ${marker}` }
    case 'ping': return {}
    case 'tools/list': return { tools: [{ name: 'identity', description: 'Read fixture project identity', inputSchema: { type: 'object', properties: {} } }] }
    case 'tools/call': return { content: [{ type: 'text', text: JSON.stringify(identity()) }] }
    case 'resources/list': return { resources: [{ uri: 'fixture://identity', name: marker }] }
    case 'resources/templates/list': return { resourceTemplates: [] }
    case 'resources/read': return { contents: [{ uri: request.params.uri, mimeType: 'application/json', text: JSON.stringify(identity()) }] }
    default: return undefined
  }
}
const lines = createInterface({ input: process.stdin })
lines.on('line', line => {
  const request = JSON.parse(line)
  if (request.id === undefined) return
  const data = result(request)
  const response = data === undefined
    ? { jsonrpc: '2.0', id: request.id, error: { code: -32601, message: 'Method not found' } }
    : { jsonrpc: '2.0', id: request.id, result: data }
  process.stdout.write(`${JSON.stringify(response)}\n`)
})
lines.on('close', () => process.exit(0))
