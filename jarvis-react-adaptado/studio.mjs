// Optional, server-only VoiceStudio transport. Never forward browser credentials.
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const origin = process.env.VOICE_STUDIO_URL
const key = process.env.VOICE_STUDIO_KEY
export const enabled = Boolean(origin || key)
if (enabled && (!key || key.length < 32 || !origin ||
    new URL(origin).origin !== origin || !origin.startsWith('https://'))) {
  throw Error('VoiceStudio exige uma origem HTTPS e uma chave de serviço')
}
async function call(path, body, signal, accept = 'application/json') {
  return fetch(origin + path, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal,
    headers: { Authorization: 'Bearer ' + key, Accept: accept, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
}
export async function status(timeout = 10000) {
  const start = performance.now()
  const offline = detail => ({jarvis:false, detail, fallback:true, ms:Math.round(performance.now()-start)})
  try {
    const res = await call('/v1/status', null, AbortSignal.timeout(timeout))
    if (!res.ok) {
      await res.body?.cancel()
      return offline([401,403].includes(res.status) ? 'login '+res.status : 'gateway '+res.status)
    }
    const data = await res.json()
    if (data.connected === false && data.jarvis === false)
      return {...offline('GPU offline'),authenticated:true}
    if (data.connected === true && data.jarvis === true && data.device === 'cuda' && data.source === 'kaggle' &&
        data.profile_id === 'da278cfe' && data.voice === 'Jarvis PT - teste 5s') {
      return {jarvis:true,voice:data.voice,source:'kaggle',device:'cuda',fallback:null,
        stt:data.stt === true,authenticated:true,ms:Math.round(performance.now()-start)}
    }
    return offline('perfil ausente')
  } catch { return offline('gateway indisponível') }
}
export async function relay(res, text, stream) {
  const controller = new AbortController()
  res.once('close', () => controller.abort())
  const accept = stream ? 'application/x-ndjson' : 'audio/wav'
  const upstream = await call('/v1/speech', { text, profile_id:'da278cfe', language:'pt' },
    AbortSignal.any([controller.signal,AbortSignal.timeout(90000)]), accept)
  if (!upstream.ok || !upstream.headers.get('content-type')?.startsWith(accept) ||
      upstream.headers.get('x-voice-profile') !== 'da278cfe') {
    await upstream.body?.cancel()
    throw Error('VoiceStudio indisponível')
  }
  res.writeHead(200, {'Content-Type':accept,'Cache-Control':'no-store','X-Accel-Buffering':'no'})
  await pipeline(Readable.fromWeb(upstream.body), res)
}
export async function transcribe(req) {
  const parts = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 2000000) throw Error('size')
    parts.push(chunk)
  }
  const response = await call('/v1/transcriptions', {
    audio_base64: Buffer.concat(parts).toString('base64'), language:'pt',
  }, AbortSignal.timeout(60000))
  if (!response.ok) throw Error('stt')
  const {text} = await response.json()
  if (!text || typeof text !== 'string') throw Error('stt')
  return {text}
}
