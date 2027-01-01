// Servidor do dashboard Jarvis CEO (adaptado de iayushch/jarvis-ai-react).
// Serve o build estático (dist/) atrás de gate server-side: usuário DASHBOARD_USER (padrão "max")
// + senha DASHBOARD_PASSWORD definida só no Environment da Render. Sem a variável, responde 503
// e não mostra dado nenhum.
//
// Voz Jarvis PT (VoiceStudio): endpoint gated /api/voice usa um par Ed25519 DEDICADO deste
// dashboard. A privada nunca vai para repo/chat/log: ou vem da variável secreta
// JARVIS_DASHBOARD_PRIVATE_KEY (PKCS8 PEM ou base64 DER, definida pelo Max na Render), ou é
// gerada só em memória neste processo (muda a cada restart — registrar a pública de novo).
// Só a chave PÚBLICA é exposta, atrás do gate, em /api/voice/key, para o Max registrar no
// VoiceStudio. Perfil exigido exato: "Jarvis PT - teste 5s" / da278cfe. Sem GPU, sem perfil ou
// sem registro, o painel mantém a resposta em texto.
import { fileURLToPath } from 'node:url'
import { dotEnabled, logs, messagesMcp } from './messages.mjs'
import * as studio from './studio.mjs'
import { segments } from './segments.mjs'
import { WebSocketServer } from 'ws'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { createPrivateKey, createPublicKey, generateKeyPairSync, randomUUID, sign, verify, timingSafeEqual } from 'node:crypto'

const PORT = Number(process.env.PORT ?? 8787)
const USER = process.env.DASHBOARD_USER ?? 'max'
const PASS = process.env.DASHBOARD_PASSWORD ?? ''
const ROOT = fileURLToPath(new URL('./dist/', import.meta.url))
const STUDIO = 'https://caju-voice-studio-86029.onrender.com'
const VOICE_NAME = 'Jarvis PT - teste 5s'
const VOICE_ID = 'da278cfe'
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

// ── chave dedicada do dashboard (nunca logar a privada) ─────────────────────
function loadKeyPair() {
  const raw = process.env.JARVIS_DASHBOARD_PRIVATE_KEY ?? ''
  if (raw.trim()) {
    try {
      const pem = raw.includes('BEGIN') ? raw.replace(/\\n/g, '\n') : null
      const privateKey = pem
        ? createPrivateKey(pem)
        : createPrivateKey({ key: Buffer.from(raw.trim(), 'base64'), format: 'der', type: 'pkcs8' })
      return { privateKey, publicKey: createPublicKey(privateKey), persistent: true }
    } catch {
      console.error('JARVIS_DASHBOARD_PRIVATE_KEY inválida; gerando chave efêmera em memória')
    }
  }
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  return { privateKey, publicKey, persistent: false }
}
const keyPair = loadKeyPair()
const spkiDer = keyPair.publicKey.export({ format: 'der', type: 'spki' })
const PUBLIC_HEX = spkiDer.subarray(spkiDer.length - 32).toString('hex')
const PUBLIC_SPKI_B64 = spkiDer.toString('base64')

// ── VoiceStudio: login Ed25519 + list_voices + stream/tts ───────────────────
let studioSession = null // { cookie, expiresAt }
let statusCache = null // { at, body }

async function studioFetch(path, { method = 'GET', headers = {}, body, timeoutMs = 20000 } = {}) {
  return fetch(STUDIO + path, { method, headers, body, redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs) })
}

let checking
async function readyCookie() {
  if (checking) return checking
  checking = (async () => {
    for (let attempt = 0; ; attempt++) {
      let cookie
      try {
        cookie = await studioLogin()
        await assertJarvisProfile(cookie)
        return cookie
      } catch (err) {
        const expired = / (401|403|302|303|307|308)$/.test(err.message)
        if (expired && cookie === studioSession?.cookie) studioSession = null
        statusCache = null
        const transient = / (502|503|504)$/.test(err.message) ||
          err.name === 'TimeoutError' || err.message === 'fetch failed'
        if (attempt || !(expired && cookie || transient)) throw err
        if (transient) await new Promise(resolve => setTimeout(resolve, 1200))
      }
    }
  })().finally(() => { checking = null })
  return checking
}

async function studioLogin() {
  if (studioSession && studioSession.expiresAt > Date.now()) return studioSession.cookie
  const ch = await studioFetch('/_studio/challenge', {timeoutMs: 55000})
  if (!ch.ok) throw new Error(`challenge ${ch.status}`)
  const { challenge } = await ch.json()
  if (typeof challenge !== 'string' || !challenge) throw new Error('challenge inválido')
  const signature = sign(null, Buffer.from(challenge, 'utf8'), keyPair.privateKey).toString('hex')
  const res = await studioFetch('/_studio/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challenge, signature }),
  })
  if (!res.ok) throw new Error(`login ${res.status}`)
  const setCookie = res.headers.get('set-cookie') ?? ''
  const m = setCookie.match(/__Host-studio=[^;]+/)
  if (!m) throw new Error('cookie ausente')
  studioSession = { cookie: m[0], expiresAt: Date.now() + 5.5 * 60 * 60 * 1000 }
  return studioSession.cookie
}

function parseMcpBody(text, id) {
  const trimmed = text.trim()
  if (trimmed.startsWith('{')) return JSON.parse(trimmed)
  let last = null
  for (const line of trimmed.split('\n')) {
    if (line.startsWith('data:')) {
      try { last = JSON.parse(line.slice(5).trim()); if (last.id === id) return last } catch { /* ignora linha parcial */ }
    }
  }
  if (!last) throw new Error('resposta MCP inválida')
  return last
}

async function mcpCall(cookie, method, params, sessionId) {
  const notification = method.startsWith('notifications/')
  const id = randomUUID()
  const res = await studioFetch('/mcp/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'X-OmniVoice-Client-Id': 'caju-jarvis-pwa',
      Cookie: cookie,
      ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', ...(notification ? {} : {id}), method, params }),
  })
  if (!res.ok) throw new Error(`mcp ${method} ${res.status}`)
  const raw = await res.text()
  if (notification && !raw.trim()) return
  const json = parseMcpBody(raw, id)
  if (json.error || json.result?.isError || (!notification && (json.id !== id || !json.result)))
    throw new Error('MCP falhou em ' + method)
  return { json, sessionId: res.headers.get('mcp-session-id') ?? sessionId }
}

function findProfiles(node, out = []) {
  if (Array.isArray(node)) node.forEach((n) => findProfiles(n, out))
  else if (node && typeof node === 'object') {
    const name = node.name ?? node.voice_name ?? node.display_name
    const id = node.profile_id ?? node.id ?? node.voice_id
    if (typeof name === 'string' && typeof id === 'string') out.push({ name, id })
    Object.values(node).forEach((v) => findProfiles(v, out))
  } else if (typeof node === 'string' && (node.startsWith('{') || node.startsWith('['))) {
    try { findProfiles(JSON.parse(node), out) } catch { /* texto comum */ }
  }
  return out
}

async function assertJarvisProfile(cookie) {
  const init = await mcpCall(cookie, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'caju-jarvis-pwa', version: '1.0.0' },
  })
  await mcpCall(cookie, 'notifications/initialized', {}, init.sessionId)
  const res = await mcpCall(cookie, 'tools/call', { name: 'list_voices', arguments: {} }, init.sessionId)
  const profiles = findProfiles(res.json.result.structuredContent ?? res.json.result.content)
  const exact = profiles.filter((p) => p.name === VOICE_NAME && p.id === VOICE_ID)
  if (exact.length !== 1) throw new Error('perfil Jarvis PT exato ausente ou duplicado')
}

function wavFromPcm(pcm, sampleRate) {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVE', 8)
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22); header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34)
  header.write('data', 36); header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

async function* audioLines(body) {
  let pending = '', size = 0
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    size += chunk.length
    if (size > 24000000) throw new Error('áudio grande demais')
    const parts = (pending + chunk).split('\n')
    pending = parts.pop()
    yield* parts
  }
  if (pending.trim()) yield pending
}

async function jarvisSpeak(text) {
  const cookie = await readyCookie()
  const res = await studioFetch('/stream/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson', Cookie: cookie },
    body: JSON.stringify({ text, voice: VOICE_ID, language: 'pt' }),
    timeoutMs: 120000,
  })
  if (!res.ok) {
    if ([401,403].includes(res.status) && studioSession?.cookie === cookie) studioSession = null
    statusCache = null
    throw new Error('stream ' + res.status)
  }
  let sampleRate = 24000
  const chunks = []
  let done = false
  for await (const line of audioLines(res.body)) {
    if (!line.trim()) continue
    if (done) throw new Error('dados após done')
    const ev = JSON.parse(line)
    if (ev.type === 'start') sampleRate = Number(ev.sample_rate ?? ev.sampleRate ?? ev.rate_hz ?? sampleRate)
    else if (ev.type === 'audio' && typeof ev.pcm === 'string') chunks.push(Buffer.from(ev.pcm, 'base64'))
    else if (ev.type === 'done') done = true
    else if (ev.type === 'error') throw new Error('stream error')
  }
  const pcm = Buffer.concat(chunks)
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000 || !done || pcm.length === 0 || pcm.length % 2 !== 0) throw new Error('áudio incompleto')
  return wavFromPcm(pcm, sampleRate)
}

async function voiceStatus() {
  if (statusCache && Date.now() - statusCache.at < (statusCache.body.jarvis ? 15000 : 3000)) return statusCache.body
  let body
  try {
    const cookie = await readyCookie()
    body = { jarvis: true, voice: VOICE_NAME, fallback: null }
  } catch (e) {
    body = {
      jarvis: false,
      voice: null,
      detail: /^(mcp |MCP |login |challenge |perfil )/.test(e.message) ? e.message : e.name,
    }
  }
  statusCache = { at: Date.now(), body }
  return body
}

const json = (res, code, obj) =>
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(obj))

const recentVoice = []

// Caju keeps its signed inbox. Dot is isolated by its own MCP identity.
// Pending messages, replies and live activity are scoped to this process.
const queue = []
const responses = []
const pending = actor => queue.filter(m => m.destino === actor && m.status === 'na-fila')
function reply(actor, id, text) {
  const parent = queue.find(m => m.id === id && m.destino === actor)
  if (!parent) return null
  const previous = responses.find(r => r.respondeA === id)
  if (previous) return previous
  const response = {id:randomUUID(), em:new Date().toISOString(), de:actor, texto:text, respondeA:id}
  responses.push(response)
  parent.status = 'respondido'
  if (actor === 'Caju' && !pending(actor).length) revision = null
  return response
}
const bridgeTokenOk = (req) => {
  const want = process.env.CAJU_BRIDGE_TOKEN ?? ''
  const got = String(req.headers['x-caju-token'] ?? '')
  return want.length >= 16 && Buffer.byteLength(got) === Buffer.byteLength(want) && timingSafeEqual(Buffer.from(got), Buffer.from(want))
}

// The poller only sees an opaque revision. Message contents require authentication.
const usedNonces = new Map()
let revision = null
let inboxKey = null
try {
  const key = process.env.CAJU_INBOX_PUBLIC
  if (key) {
    const parsed = createPublicKey({key:Buffer.from(key,'base64'), type:'spki', format:'der'})
    if (parsed.asymmetricKeyType === 'ed25519') inboxKey = parsed
  }
} catch { console.error('CAJU_INBOX_PUBLIC inválida') }

function signed(req, body, key=inboxKey, scope='CAJU-PWA-1') {
  if (!key) return false
  const time = req.headers['x-caju-time']
  const nonce = req.headers['x-caju-nonce']
  const sig = req.headers['x-caju-signature']
  const now = Math.floor(Date.now()/1000)
  if (!/^\d{10}$/.test(time ?? '') || Math.abs(now - Number(time)) > 90 ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(nonce ?? '') ||
      typeof sig !== 'string' || sig.length !== 88 || usedNonces.has(nonce)) return false
  const message = [scope, time, nonce, req.method, req.url, body].join('\n')
  if (!verify(null, Buffer.from(message), key, Buffer.from(sig,'base64'))) return false
  for (const [id, expiry] of usedNonces) if (expiry < now) usedNonces.delete(id)
  usedNonces.set(nonce, Number(time) + 90)
  return true
}

// Only the pinned Kaggle worker may take or complete voice jobs.
// Keep at most one utterance in RAM. Never replay after dispatch.
let workerKey = null
if (/^[a-f0-9]{64}$/i.test(process.env.JARVIS_WORKER_PUBLIC || '')) {
  workerKey = createPublicKey({format:'der', type:'spki',
    key:Buffer.from('302a300506032b6570032100'+process.env.JARVIS_WORKER_PUBLIC,'hex')})
}
// V15 cannot cancel local inference. Acknowledge only the late result of a
// cancelled, already dispatched poll so its raise_for_status() loop stays alive.
const discardedPolls = new Map()
let activeUntil = 0
let voiceJob = null
function gpuReady() { return socketWorker?.readyState===1 || Date.now() < activeUntil }
async function speakOnGpu(text, res, stream) {
  const parts = []
  const socket = socketWorker
  let samples = 0
  for (const phrase of segments(text)) {
    if (res.destroyed || !gpuReady() || socketWorker !== socket) throw Error('Sessão encerrada')
    const pcm = await speakPart(phrase, res, stream, samples)
    samples += pcm.length/2
    if (!stream) parts.push(pcm)
  }
  if (!stream) return wavFromPcm(Buffer.concat(parts),24000)
  res.end(JSON.stringify({type:'done',samples})+'\n')
  return null
}
function speakPart(text, res, stream, priorSamples) {
  if (voiceJob) throw new Error('GPU ocupada')
  return new Promise((resolve,reject)=>{
    const id=randomUUID()
    const requested = performance.now()
    function publish(pcm) {
      if (!stream || res.destroyed) return
      if (!res.headersSent) {
        console.log(JSON.stringify({event:'voice_first_pcm', ms:Math.round(performance.now()-requested)}))
        res.writeHead(200, {'Content-Type':'application/x-ndjson','Cache-Control':'no-store','X-Accel-Buffering':'no'})
      }
      res.write(JSON.stringify({type:'audio',pcm:pcm.toString('base64')})+'\n')
    }
    const cancel=()=>{
      if (voiceJob?.id===id && voiceJob.sent && !voiceJob.socket) {
        for (const [key,expiry] of discardedPolls) if (expiry<=Date.now()) discardedPolls.delete(key)
        discardedPolls.set(id,Date.now()+95000)
      }
      finish(null)
    }
    const timer=setTimeout(cancel,90000)
    function finish(pcm) {
      if (voiceJob?.id!==id) return
      clearTimeout(timer)
      res.off('close',cancel)
      const socket=voiceJob.socket
      voiceJob=null
      if (!pcm && socket?.readyState===1) socket.send(JSON.stringify({id,close:true}))
      if (!pcm) {
        activeUntil=0
        reject(new Error('GPU sem áudio confirmado'))
      } else if (priorSamples*2+pcm.length>5900000) {
        reject(new Error('Áudio muito longo'))
      } else {
        if (!socket) publish(pcm)
        resolve(pcm)
      }
    }
    voiceJob={id,text,finish,publish,sent:false}
    res.once('close',cancel)
    if (socketWorker?.readyState===1) {
      Object.assign(voiceJob,{socket:socketWorker,sent:true,chunks:[],bytes:0,started:false})
      socketWorker.send(JSON.stringify({id,path:'/ws/tts',method:'GET',ws:true,role:'agent'}))
      socketWorker.send(JSON.stringify({id,data:JSON.stringify({text,voice:VOICE_ID,language:'pt'})}))
    }
  })
}

async function workerRequest(req,res) {
  if (!workerKey || !req.headers['x-caju-signature']) return json(res,403,{error:'auth'})
  try {
    let raw=''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      raw+=chunk
      if (raw.length>8000000) return json(res,413,{error:'size'})
    }
    if (!signed(req,raw,workerKey,'JARVIS-GPU-1')) return json(res,403,{error:'auth'})
    const msg=JSON.parse(raw)
    if (msg?.profile!==VOICE_ID || msg.name!==VOICE_NAME) return json(res,409,{error:'profile'})
    if (msg.op==='result' && discardedPolls.get(msg.id)>Date.now()) {
      discardedPolls.delete(msg.id)
      return json(res,200,{discarded:true})
    }
    if (voiceJob?.socket) return json(res,409,{error:"busy"})
    if (msg.op==='offline') {
      activeUntil=0
      voiceJob?.finish(null)
      return json(res,200,{ok:true})
    }
    if (msg.op==='poll' && msg.device==='cuda' && msg.ready===true) {
      activeUntil=Date.now()+15000
      if (!voiceJob || voiceJob.sent) return json(res,200,{job:null})
      voiceJob.sent=true
      return json(res,200,{job:{id:voiceJob.id,text:voiceJob.text,language:'pt',voice:VOICE_ID}})
    }
    if (msg.op!=='result' || !voiceJob?.sent || msg.id!==voiceJob.id)
      return json(res,409,{error:'job'})
    const pcm=typeof msg.pcm==='string' ? Buffer.from(msg.pcm,'base64') : null
    if (msg.done!==true || msg.rate!==24000 || !pcm || pcm.length<4800 ||
        pcm.length%2 || !pcm.some(x=>x!==0) || pcm.toString('base64')!==msg.pcm) {
      voiceJob.finish(null)
      return json(res,422,{error:'audio'})
    }
    activeUntil=Date.now()+15000
    voiceJob.finish(pcm)
    return json(res,200,{ok:true})
  } catch {return json(res,400,{error:'request'})}
}

const server=createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (url.pathname === '/healthz') return res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok')
  if (!PASS)
    return res
      .writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' })
      .end(
        '<meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#070312;color:#f4efff;font-family:system-ui;padding:24px"><h1>Caju CEO</h1><p>Defina a variável <b>DASHBOARD_PASSWORD</b> no painel da Render (Environment) e faça redeploy para liberar o acesso.</p></body>',
      )
  if (url.pathname === '/mcp/messages') return messagesMcp(req,res,pending,reply)
  if (req.url === '/api/gpu/voice' && req.method === 'POST') return workerRequest(req,res)
  if (inboxKey && req.url === '/api/caju/signal' && req.method === 'GET')
    return json(res, 200, {revision})
  const isBridge = url.pathname.startsWith('/api/caju/')
  const token = isBridge && bridgeTokenOk(req)
  if (req.url === '/api/caju/messages' && req.method === 'GET' && (token || signed(req, '')))
    return json(res, 200, {messages:pending('Caju'),responses:[]})
  if (token && !(req.url === '/api/caju/responses' && req.method === 'POST')) return json(res,403,{error:'operação restrita'})
  const signatureCandidate = req.url === '/api/caju/responses' && req.method === 'POST' &&
    inboxKey && req.headers['x-caju-signature']
  const auth = req.headers.authorization ?? ''
  const [user, pass] = auth.startsWith('Basic ')
    ? Buffer.from(auth.slice(6), 'base64').toString().split(/:(.*)/s).filter((_, i) => i < 2)
    : []
  if (!token && !signatureCandidate && (!user || !eq(user, USER) || !eq(pass ?? '', PASS)))
    return res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Caju CEO", charset="UTF-8"' }).end('Acesso restrito')

  if (req.url === '/api/agents/logs' && req.method === 'GET') return json(res,200,logs)

  // ── voz Jarvis PT, tudo atrás do gate ─────────────────────────────────────
  if (url.pathname === '/api/voice/key' && req.method === 'GET') {
    const info = {
      publicKeyHex: PUBLIC_HEX,
      publicKeySpkiBase64: PUBLIC_SPKI_B64,
      persistent: keyPair.persistent,
      profile: `${VOICE_NAME} / ${VOICE_ID}`,
      passo: 'Registrar esta chave pública no VoiceStudio (agente do dashboard) e ligar a GPU Kaggle. Sem JARVIS_DASHBOARD_PRIVATE_KEY na Render, a chave muda a cada restart e precisa registrar de novo.',
    }
    if ((req.headers.accept ?? '').includes('text/html'))
      return res
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        .end(
          `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#070312;color:#f4efff;font-family:system-ui;padding:24px;word-break:break-all"><h1>Chave pública do Jarvis (dashboard)</h1><p>Registra esta chave no VoiceStudio e liga a GPU Kaggle. Perfil exigido: <b>${info.profile}</b>.</p><p><b>Hex:</b><br>${PUBLIC_HEX}</p><p><b>SPKI base64:</b><br>${PUBLIC_SPKI_B64}</p><p>${info.passo}</p></body>`,
        )
    return json(res, 200, info)
  }
  if (url.pathname === '/api/voice/transcribe' && req.method === 'POST') {
    if (!studio.enabled || gpuReady()) return json(res,503,{error:'STT indisponível'})
    if (!/^audio\/(webm|ogg|mp4|wav)(;|$)/i.test(req.headers['content-type'] || ''))
      return json(res,415,{error:'audio'})
    try { return json(res,200,await studio.transcribe(req)) }
    catch { return json(res,503,{error:'STT indisponível'}) }
  }
  if (url.pathname === '/api/voice/status' && req.method === 'GET') return json(res, 200, studio.enabled ? await studio.status() : gpuReady() ? {jarvis:true,voice:VOICE_NAME,device:'cuda',source:'kaggle',fallback:null} : {jarvis:false, detail:'VoiceStudio não configurado'})
  if (url.pathname === '/api/voice' && req.method === 'POST') {
    const now = Date.now()
    while (recentVoice.length && recentVoice[0] <= now-60000) recentVoice.shift()
    if (recentVoice.length >= 20) return json(res,429,{error:'limite de voz'})
    recentVoice.push(now)
    let raw = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 4096) return json(res, 413, { error: 'texto grande demais' })
    }
    let text = ''
    try { text = String(JSON.parse(raw).text ?? '').trim() } catch { /* cai no 400 abaixo */ }
    if (!text || text.length > 1000) return json(res, 400, { error: 'texto inválido (1-1000 caracteres)' })
    try {
      const stream = req.headers.accept === 'application/x-ndjson'
      if (studio.enabled) return await studio.relay(res,text,stream)
      if (stream && !gpuReady()) throw Error('VoiceStudio não configurado')
      const wav = gpuReady() ? await speakOnGpu(text,res,stream) : await jarvisSpeak(text)
      if (!wav) return
      return res.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' }).end(wav)
    } catch (e) {
      if (res.headersSent || res.destroyed) return res.destroy()
      studioSession = null
      statusCache = null
      return json(res, 503, {
        error: 'VoiceStudio indisponível',
        detail: e instanceof studio.Unavailable ? e.message : 'síntese indisponível',
      })
    }
  }

  if (url.pathname === '/api/caju/messages' && req.method === 'GET')
    return json(res, 200, { messages:queue, responses, logs, dotEnabled })
  if (url.pathname === '/api/caju/messages' && req.method === 'POST') {
    let raw = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 4096) return json(res, 413, { error: 'recado grande demais' })
    }
    let body = {}
    try { body = JSON.parse(raw) } catch { /* cai no 400 */ }
    const text = String(body?.text ?? '').trim()
    if (!text || text.length > 500) return json(res, 400, { error: 'recado inválido (1-500 caracteres)' })
    const destino = body.destino ?? 'Caju'
    if (!['Caju','Dot'].includes(destino)) return json(res,400,{error:'destino inválido'})
    if (destino === 'Dot' && !dotEnabled) return json(res,503,{error:'Dot sem conexão configurada'})
    if (queue.length >= 100) {
      const idx = queue.findIndex(m => m.status === 'respondido')
      if (idx < 0) return json(res,429,{error:'fila cheia'})
      const [old] = queue.splice(idx,1)
      const replyIndex = responses.findIndex(r => r.respondeA === old.id)
      if (replyIndex >= 0) responses.splice(replyIndex,1)
    }
    const msg = { id: randomUUID(), em: new Date().toISOString(), destino,
      via: body.via === 'texto' ? 'texto' : 'voz', texto: text, status: 'na-fila' }
    if (destino === 'Caju') revision = randomUUID()
    queue.push(msg)
    return json(res, 201, { ok:true, message:msg })
  }
  if (url.pathname === '/api/caju/responses' && req.method === 'POST') {
    let raw = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 4096) return json(res, 413, { error: 'resposta grande demais' })
    }
    if (!token && !signed(req, raw)) return json(res,403,{error:'assinatura inválida'})
    let body
    try { body = JSON.parse(raw) } catch { return json(res,400,{error:'JSON inválido'}) }
    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    if (!text || text.length > 1000) return json(res,400,{error:'resposta inválida'})
    const previous = responses.some(r => r.respondeA === body.respondeA)
    const response = reply('Caju',body.respondeA,text)
    if (!response) return json(res,404,{error:'recado não encontrado'})
    return json(res,previous ? 200 : 201,{ok:true,response})
  }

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
})

// Compatibility with the already-running Kaggle VoiceStudio worker.
// This socket can only deliver PCM for a dashboard-initiated request.
const workers = new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:2000000})
let socketWorker = null
server.on('upgrade',(req,socket,head)=>{
  if (!workerKey || req.url !== '/_studio/worker' || req.headers.origin || workers.clients.size>=12)
    return socket.destroy()
  workers.handleUpgrade(req,socket,head,ws=>{
    const challenge='VoiceStudio session '+randomUUID()
    const timeout=setTimeout(()=>ws.terminate(),10000)
    let heartbeat, alive=true
    ws.on('error',()=>ws.terminate())
    ws.on('close',()=>{
      clearTimeout(timeout)
      clearInterval(heartbeat)
      if (socketWorker===ws) {
        socketWorker=null
        if (voiceJob?.socket===ws) voiceJob.finish(null)
      }
    })
    ws.once('message',(data,binary)=>{
      if (binary || !/^[0-9a-f]{128}$/.test(data.toString()) ||
          !verify(null,Buffer.from(challenge),workerKey,Buffer.from(data.toString(),'hex')) ||
          socketWorker) return ws.terminate()
      clearTimeout(timeout)
      socketWorker=ws
      statusCache=null
      ws.on('pong',()=>{alive=true})
      heartbeat=setInterval(()=>{
        if (!alive) return ws.terminate()
        alive=false
        ws.ping()
      },20000)
      ws.on('message',(buf,isBinary)=>{
        const job=voiceJob
        if (!job || job.socket!==ws || isBinary) return
        try {
          const packet=JSON.parse(buf.toString())
          if (packet.id!==job.id) return
          if (packet.close || packet.status) return job.finish(null)
          if (typeof packet.audio==='string') {
            const chunk=Buffer.from(packet.audio,'base64')
            job.bytes+=chunk.length
            if (!job.started || job.bytes>5900000 || !chunk.length || chunk.length%2 ||
                job.chunks.length>=4096 || chunk.toString('base64')!==packet.audio)
              return job.finish(null)
            job.chunks.push(chunk)
            if (job.audible) job.publish(chunk)
            else if (chunk.some(n=>n!==0)) {
              job.audible=true
              for (const part of job.chunks) job.publish(part)
            }
          } else {
            const event=JSON.parse(packet.data)
            if (event.type==='ready') return
            if (event.type==='start' && !job.started && event.engine==='omnivoice' &&
                event.channels===1 && event.sample_rate===24000 && event.format==='pcm16') {
              job.started=true
              return
            }
            if (event.type==='done' && job.started && job.bytes>=4800 &&
                event.samples===job.bytes/2 && event.sample_rate===24000) {
              const pcm=Buffer.concat(job.chunks)
              return job.finish(pcm.some(n=>n!==0)?pcm:null)
            }
            job.finish(null)
          }
        } catch { job.finish(null) }
      })
      ws.send('ready')
    })
    ws.send(challenge)
  })
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Jarvis CEO dashboard on ${server.address().port}`)
  if (studio.enabled && process.env.VOICE_CHECK_ON_START === '1') {
    void studio.status(65000).then(state => console.log(JSON.stringify({
      event:'studio_connect', authenticated:state.authenticated === true,
      gpu:state.jarvis === true, detail:state.detail, ms:state.ms,
    })))
  }
})
