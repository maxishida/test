import type { JarvisProps } from './jarvis'

export const services: Pick<JarvisProps, 'onSpeak'> = {
  async onSpeak(text, signal) {
    const res = await fetch('/api/voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
      body: JSON.stringify({ text }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(165000)]) : AbortSignal.timeout(165000),
    })
    if (!res.ok) {
      const { detail } = await res.json().catch(() => ({}))
      if (detail === 'GPU offline') throw new Error('GPU desconectada')
      if (detail === 'GPU ocupada') throw new Error(detail)
      throw new Error('síntese indisponível (' + res.status + ')')
    }
    if (res.headers.get('content-type')?.startsWith('application/x-ndjson') && res.body) return res.body
    throw new Error('Streaming PCM indisponível')
  },
}

export async function transcribe(audio: Blob, signal?: AbortSignal) {
  const res = await fetch('/api/voice/transcribe', {
    method: 'POST', body: audio, signal: AbortSignal.any([AbortSignal.timeout(65000), ...(signal ? [signal] : [])]),
  })
  if (!res.ok) throw new Error('Transcrição indisponível')
  const { text } = await res.json()
  if (typeof text !== 'string' || !text.trim()) throw new Error('Sem fala')
  return text.trim()
}
