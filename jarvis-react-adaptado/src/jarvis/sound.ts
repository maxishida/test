/**
 * Efeitos e cama sonora sintetizados via WebAudio (sem arquivos .mp3 nesta adaptação:
 * a publicação no GitHub é só texto). A fala do Jarvis é a voz PT-BR do navegador
 * (speechSynthesis em assistant.ts); Jarvis PT via VoiceStudio entra quando a GPU estiver ativa.
 */
export type Effect = 'alert' | 'click' | 'lock' | 'open' | 'shift'

const TONES: Record<Effect, [number, number, number]> = {
  // [frequência inicial, frequência final, segundos]
  alert: [880, 440, 0.28],
  click: [1200, 900, 0.06],
  lock: [520, 1040, 0.22],
  open: [330, 660, 0.3],
  shift: [660, 990, 0.14],
}

export class Sounds {
  muted = false
  private ctx: AudioContext | null = null
  private bed: { osc: OscillatorNode; gain: GainNode } | null = null

  private audio(): AudioContext | null {
    if (typeof window === 'undefined') return null
    this.ctx ??= new AudioContext()
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    return this.ctx
  }
  warm(_urls: string[]) {
    // Nada para pré-carregar: efeitos são sintetizados.
  }
  effect(name: Effect, volume = 1) {
    if (this.muted) return
    const ctx = this.audio()
    if (!ctx) return
    const [from, to, seconds] = TONES[name]
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(from, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), ctx.currentTime + seconds)
    gain.gain.setValueAtTime(0.12 * volume, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + seconds)
  }
  speak(_url: string) {
    // Linhas gravadas removidas; quem fala é speechSynthesis pt-BR.
  }
  hush() {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
  }
  music(on: boolean) {
    const ctx = this.audio()
    if (!ctx) return
    if (on && !this.bed && !this.muted) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = 110
      gain.gain.value = 0.015
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      this.bed = { osc, gain }
    }
    if (!on && this.bed) {
      this.bed.osc.stop()
      this.bed = null
    }
  }
  silence() {
    this.hush()
    this.music(false)
  }
}

/** Compatível com o original: resolve a duração de um áudio (0: desconhecida). */
export function loadSound(source: Blob | string) {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source)
  return new Promise<{ url: string; seconds: number }>((done, fail) => {
    if (!url) return done({ url, seconds: 0 })
    const audio = new Audio()
    audio.onloadedmetadata = () => done({ url, seconds: Number.isFinite(audio.duration) ? audio.duration : 0 })
    audio.onerror = () => fail(new Error('This sound cannot be played.'))
    audio.src = url
  })
}
