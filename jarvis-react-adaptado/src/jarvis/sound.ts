import { playSpeech, type Speech } from './playback'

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
  unlock() { this.audio() }
  private controller?: AbortController
  begin() {
    this.hush()
    this.controller = new AbortController()
    return this.controller.signal
  }
  async speak(source: Speech, signal: AbortSignal, first: () => void) {
    const context = this.audio()
    if (!context || this.muted) throw Error('Áudio desativado')
    await playSpeech(context, source, signal, first)
  }
  hush() {
    this.controller?.abort()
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
