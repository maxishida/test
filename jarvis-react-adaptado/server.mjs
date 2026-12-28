// Servidor do dashboard Jarvis CEO (adaptado de iayushch/jarvis-ai-react).
// Serve o build estático (dist/) atrás de gate server-side: usuário DASHBOARD_USER (padrão "max")
// + senha DASHBOARD_PASSWORD definida só no Environment da Render. Sem a variável, responde 503
// e não mostra dado nenhum. Nenhuma rota de LLM/TTS/STT, nenhuma chave neste processo.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { timingSafeEqual } from 'node:crypto'

const PORT = Number(process.env.PORT ?? 8787)
const USER = process.env.DASHBOARD_USER ?? 'max'
const PASS = process.env.DASHBOARD_PASSWORD ?? ''
const ROOT = new URL('./dist/', import.meta.url).pathname
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json',
}
const eq = (a, b) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (url.pathname === '/healthz') return res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok')
  if (!PASS)
    return res
      .writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' })
      .end(
        '<meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#070312;color:#f4efff;font-family:system-ui;padding:24px"><h1>Caju CEO</h1><p>Defina a variável <b>DASHBOARD_PASSWORD</b> no painel da Render (Environment) e faça redeploy para liberar o acesso.</p></body>',
      )
  const auth = req.headers.authorization ?? ''
  const [user, pass] = auth.startsWith('Basic ')
    ? Buffer.from(auth.slice(6), 'base64').toString().split(/:(.*)/s).filter((_, i) => i < 2)
    : []
  if (!user || !eq(user, USER) || !eq(pass ?? '', PASS))
    return res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Caju CEO", charset="UTF-8"' }).end('Acesso restrito')
  const rel = url.pathname === '/' ? 'index.html' : normalize(url.pathname).replace(/^\/+/, '')
  if (rel.startsWith('..')) return res.writeHead(404).end()
  try {
    const body = await readFile(join(ROOT, rel))
    res
      .writeHead(200, {
        'Content-Type': TYPES[extname(rel)] ?? 'application/octet-stream',
        'Cache-Control': rel === 'index.html' || rel === 'sw.js' || rel === 'manifest.webmanifest' ? 'no-cache' : 'public, max-age=31536000, immutable',
      })
      .end(body)
  } catch {
    // SPA fallback
    try {
      const body = await readFile(join(ROOT, 'index.html'))
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }).end(body)
    } catch {
      res.writeHead(404).end()
    }
  }
}).listen(PORT, '0.0.0.0', () => console.log(`Jarvis CEO dashboard on ${PORT}`))
