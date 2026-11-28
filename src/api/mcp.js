// Minimal MCP client: the Sixt server is stateless over streamable HTTP and needs no sign-in.
// In dev we go through the Vite proxy (/mcp); in a production build we call the server directly.
const DIRECT = 'https://hackatum26-mcp-stage.goorange.sixt.com/customer/mcp'
const ENDPOINT = import.meta.env?.DEV ? '/mcp' : (import.meta.env?.VITE_MCP_URL || DIRECT)

let nextId = 1

function readBody(text) {
  const t = text.trim()
  if (t.startsWith('{')) return JSON.parse(t)
  // Server-sent events: take the last data line.
  const data = t.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim())
  return JSON.parse(data[data.length - 1])
}

// Calls one tool and returns its structured result. Tool-level failures throw an error with isToolError set.
export async function callTool(name, args = {}, signal) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method: 'tools/call', params: { name, arguments: args } }),
    signal,
  })
  if (!res.ok) throw new Error(`Sixt server answered ${res.status}`)
  const msg = readBody(await res.text())
  if (msg.error) throw new Error(msg.error.message || 'Sixt server error')
  const r = msg.result
  if (r.isError) {
    const e = new Error(r.content?.[0]?.text || 'Sixt tool error')
    e.isToolError = true
    throw e
  }
  return r.structuredContent ?? JSON.parse(r.content[0].text)
}
