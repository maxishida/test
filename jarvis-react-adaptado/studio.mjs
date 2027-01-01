// Optional, server-only VoiceStudio transport. Never forward browser credentials.
import { setTimeout as delay } from 'node:timers/promises'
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
export class Unavailable extends Error {}

// Retry only read-only probes. A lost POST may already have reached the GPU.
export async function status(timeout = 65000, parent = new AbortController().signal) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(timeout)])
  const start = performance.now()
  let result
  for (const wait of [0, 500, 1000, 2000, 4000, 8000, 12000, 16000, 18000]) {
    if (wait) {
      try { await delay(wait, undefined, {signal}) } catch { break }
    }
    result = await probe(AbortSignal.any([signal, AbortSignal.timeout(12000)]))
    if (!/^gateway (502|503|504|indisponível)$/.test(result.detail ?? '')) break
  }
  return {...result, ms:Math.round(performance.now()-start)}
}

async function probe(signal) {
  const start = performance.now()
  const offline = detail => ({jarvis:false, detail, ms:Math.round(performance.now()-start)})
  try {
    const res = await call('/v1/status', null, signal)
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
        busy:data.busy === true,stt:data.stt === true,authenticated:true,ms:Math.round(performance.now()-start)}
    }
    return offline('perfil ausente')
  } catch { return offline('gateway indisponível') }
}
export async function relay(res, text, stream) {
  const controller = new AbortController()
  res.once('close', () => { if (!res.writableFinished) controller.abort() })
  let state = await status(65000, controller.signal)
  // An aborted previous stream may still be releasing the worker.
  for (const ms of [120, 300, 650]) {
    if (!state.busy) break
    await delay(ms, undefined, {signal:controller.signal})
    state = await status(2000, controller.signal)
  }
  if (state.busy) throw new Unavailable('GPU ocupada')
  controller.signal.throwIfAborted()
  if (!state.jarvis) throw new Unavailable(state.detail)
  const accept = stream ? 'application/x-ndjson' : 'audio/wav'
  const upstream = await call('/v1/speech', { text, profile_id:'da278cfe', language:'pt' },
    AbortSignal.any([controller.signal,AbortSignal.timeout(90000)]), accept)
  if (!upstream.ok || !upstream.headers.get('content-type')?.startsWith(accept) ||
      upstream.headers.get('x-voice-profile') !== 'da278cfe') {
    await upstream.body?.cancel()
    throw Error('VoiceStudio indisponível')
  }
  res.writeHead(200, {'Content-Type':accept,'Cache-Control':'no-store','X-Accel-Buffering':'no'})
  await pipeline(Readable.fromWeb(upstream.body), res, {signal:controller.signal})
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
