import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const PORT = Number(process.env.PORT ?? 8787)
const html = await readFile(new URL('./public/index.html', import.meta.url))
createServer((req, res) => {
  if (req.url === '/healthz') return res.writeHead(200, {'Content-Type':'text/plain'}).end('ok')
  if (req.url === '/' || req.url === '/index.html')
    return res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}).end(html)
  res.writeHead(404).end()
}).listen(PORT, '0.0.0.0', () => console.log(`Caju CEO dashboard on ${PORT}`))
