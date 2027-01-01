export type Speech = Blob | string | ReadableStream<Uint8Array>

async function* frames(stream: ReadableStream<Uint8Array>, signal: AbortSignal) {
  const reader = stream.getReader()
  const cancel = () => void reader.cancel().catch(() => {})
  signal.addEventListener('abort', cancel, { once: true })
  const decoder = new TextDecoder()
  let pending = ''
  let bytes = 0
  let done = false
  let audible = false
  try {
    while (true) {
      const part = await reader.read()
      signal.throwIfAborted()
      if (part.done) break
      pending += decoder.decode(part.value, { stream: true })
      if (pending.length > 9000000) throw Error('Frame grande')
      const lines = pending.split('\n')
      pending = lines.pop()!
      for (const line of lines) {
        if (done) throw Error('Após fim')
        const frame = JSON.parse(line)
        if (frame.type === 'done' && bytes && frame.samples === bytes / 2) {
          done = true
          continue
        }
        if (frame.type !== 'audio' || typeof frame.pcm !== 'string') throw Error('Frame inválido')
        const data = atob(frame.pcm)
        bytes += data.length
        if (!data.length || data.length % 2 || bytes > 5900000) throw Error('PCM inválido')
        const pcm = new Float32Array(data.length / 2)
        for (let i = 0; i < data.length; i += 2) {
          const sample = data.charCodeAt(i) | (data.charCodeAt(i + 1) << 8)
          pcm[i / 2] = ((sample << 16) >> 16) / 32768
        }
        audible ||= pcm.some(x=>x!==0)
        yield pcm
      }
    }
    if (!done || !audible || pending.trim()) throw Error('Fluxo incompleto')
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
    reader.releaseLock()
  }
}

export async function playSpeech(ctx: AudioContext, speech: Speech, signal: AbortSignal, first: () => void, output: AudioNode = ctx.destination) {
  const nodes = new Set<AudioBufferSourceNode>()
  let next = 0
  let last = Promise.resolve()
  let started = false
  let samples = 0
  let blocks = 0
  const start = performance.now()
  let firstPcmMs = 0
  let rejectAbort!: (e: unknown) => void
  const interrupted = new Promise<never>((_, reject) => { rejectAbort = reject })
  const stop = () => {
    for (const node of nodes) {
      node.stop()
      node.disconnect()
    }
  }
  const queue = (buffer: AudioBuffer) => {
    signal.throwIfAborted()
    if (ctx.state !== 'running') throw Error('Áudio bloqueado')
    const node = ctx.createBufferSource()
    node.buffer = buffer
    node.connect(output)
    nodes.add(node)
    last = new Promise<void>(resolve => {
      node.onended = () => { nodes.delete(node); node.disconnect(); resolve() }
    })
    next = Math.max(ctx.currentTime, next)
    node.start(next)
    next += buffer.duration
    if (!started) { started = true; first() }
  }
  const abort = () => {
    stop()
    rejectAbort(signal.reason)
  }
  signal.throwIfAborted()
  // A browser may suspend its output device before delivering onended.
  void interrupted.catch(() => {})
  signal.addEventListener('abort', abort, { once: true })
  try {
    if (speech instanceof ReadableStream) {
      for await (const pcm of frames(speech, signal)) {
        if (!blocks++) firstPcmMs = Math.round(performance.now() - start)
        samples += pcm.length
        const buffer = ctx.createBuffer(1, pcm.length, 24000)
        buffer.getChannelData(0).set(pcm)
        queue(buffer)
      }
    } else {
      const source = typeof speech === 'string' ? await fetch(speech, { signal }) : speech
      const buffer = await ctx.decodeAudioData(await source.arrayBuffer())
      if (!buffer.length || !buffer.getChannelData(0).some(v => v !== 0)) throw Error('Áudio vazio')
      queue(buffer)
    }
    const transferMs = Math.round(performance.now() - start)
    await Promise.race([last, interrupted])
    if (blocks) return { samples, blocks, firstPcmMs, transferMs, durationMs: Math.round(samples / 24),
      totalMs: Math.round(performance.now() - start) }
  } finally {
    signal.removeEventListener('abort', abort)
    stop()
  }
}
