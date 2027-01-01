import { timingSafeEqual, randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'

const names = ['Caju', 'Dot', 'Muse', 'Codex']
const keys = new Map()
for (const name of names) {
  const key = process.env['JARVIS_MCP_' + name.toUpperCase()]
  if (!key) continue
  if (key.length < 32 || [...keys.values()].includes(key)) throw Error('Use chaves MCP distintas de 32 ou mais caracteres')
  keys.set(name, key)
}

export const dotEnabled = keys.has('Dot')
export const logs = []

function principal(req) {
  const received = Buffer.from(req.headers.authorization ?? '')
  for (const [name, key] of keys) {
    const expected = Buffer.from('Bearer ' + key)
    if (received.length === expected.length && timingSafeEqual(received, expected)) return name
  }
}

function result(data, isError = false) {
  return {content: [{type: 'text', text: JSON.stringify(data)}], isError}
}

// Each HTTP request binds tools to its authenticated actor. No task creation via MCP.
export async function messagesMcp(req, res, pending, reply) {
  if (req.headers.origin) return res.writeHead(403).end()
  const actor = principal(req)
  if (!actor) return res.writeHead(401, {'WWW-Authenticate':'Bearer'}).end()
  if (req.method !== 'POST') return res.writeHead(405, {Allow:'POST'}).end()
  const server = new McpServer({ name:'jarvis-messages', version:'1.0.0' })
  if (actor === 'Caju' || actor === 'Dot') {
    server.registerTool('list_tasks', {
      description:'Lista apenas as tarefas pendentes deste agente. Use o id para evitar execução repetida.',
      inputSchema:{},
    }, async () => result(pending(actor)))
    server.registerTool('reply_task', {
      description:'Responde a uma tarefa da própria fila. A primeira resposta é mantida.',
      inputSchema:{ id:z.string().uuid(), text:z.string().trim().min(1).max(1000) },
    }, async ({id,text}) => {
      const response = reply(actor,id,text)
      return response ? result(response) : result({error:'Tarefa ausente'},true)
    })
  }
  server.registerTool('publish_log', {
    description:'Envia um resumo de atividade ao painel de Max. Não envie segredos ou dados sensíveis.',
    inputSchema:{ text:z.string().trim().min(1).max(500) },
  }, async ({text}) => {
    const entry = {id:randomUUID(), de:actor, em:new Date().toISOString(), texto:text}
    logs.push(entry)
    if (logs.length > 100) logs.shift()
    return result({id:entry.id})
  })
  const transport = new StreamableHTTPServerTransport({sessionIdGenerator:undefined, enableJsonResponse:true})
  res.once('close', () => { void server.close().catch(() => {}) })
  try {
    await server.connect(transport)
    await transport.handleRequest(req,res)
  } catch {
    if (!res.headersSent) res.writeHead(400)
    res.end()
  }
}
