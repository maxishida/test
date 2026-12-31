import type { JarvisProps } from './jarvis'

export const services: Pick<JarvisProps, 'onSpeak'> = {
  async onSpeak(text, signal) {
    const res = await fetch('/api/voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
      body: JSON.stringify({ text }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(95000)]) : AbortSignal.timeout(95000),
    })
    if (!res.ok) throw new Error('Síntese indisponível')
    if (res.headers.get('content-type')?.startsWith('application/x-ndjson') && res.body) return res.body
    if (!res.headers.get('content-type')?.startsWith('audio/wav')) throw new Error('Formato inválido')
    return res.blob()
  },
}

export async function transcribe(audio: Blob) {
  const res = await fetch('/api/voice/transcribe', {
    method: 'POST', body: audio, signal: AbortSignal.timeout(65000),
  })
  if (!res.ok) throw new Error('Transcrição indisponível')
  const { text } = await res.json()
  if (typeof text !== 'string' || !text.trim()) throw new Error('Sem fala')
  return text.trim()
}
