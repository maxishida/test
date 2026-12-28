import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { timingSafeEqual } from 'node:crypto'
const PORT = Number(process.env.PORT ?? 8787)
const USER = process.env.DASHBOARD_USER ?? 'max'
const PASS = process.env.DASHBOARD_PASSWORD ?? ''
const html = await readFile(new URL('./public/index.html', import.meta.url))
const eq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }
createServer((req, res) => {
  if (req.url === '/healthz') return res.writeHead(200, {'Content-Type':'text/plain'}).end('ok')
  if (!PASS) return res.writeHead(503, {'Content-Type':'text/html; charset=utf-8'}).end(
    '<meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#070312;color:#f4efff;font-family:system-ui;padding:24px"><h1>Caju CEO</h1><p>Defina a variável <b>DASHBOARD_PASSWORD</b> no painel da Render (Environment) e faça redeploy para liberar o acesso.</p></body>')
  const auth = req.headers.authorization ?? ''
  const [user, pass] = auth.startsWith('Basic ') ? Buffer.from(auth.slice(6), 'base64').toString().split(/:(.*)/s).filter((_, i) => i < 2) : []
  if (!user || !eq(user, USER) || !eq(pass ?? '', PASS))
    return res.writeHead(401, {'WWW-Authenticate':'Basic realm="Caju CEO", charset="UTF-8"'}).end('Acesso restrito')
  if (req.url === '/' || req.url === '/index.html')
    return res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}).end(html)
  res.writeHead(404).end()
}).listen(PORT, '0.0.0.0', () => console.log(`Caju CEO dashboard on ${PORT}`))
