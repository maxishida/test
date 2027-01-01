import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SERVICES } from './data'
import type { Phase } from './assistant'
import { clockAt } from './log'
import { useAssistant, useDraw, useView } from './use-assistant'
import { StarloomMark } from './lib/StarloomLogo'

const hash = (n: number) => {
  const s = Math.sin(n * 53.3) * 43758.5453
  return s - Math.floor(s)
}
const PHASES: [Phase, string][] = [
  ['standby', 'prontidão'],
  ['listening', 'ouvindo'],
  ['thinking', 'pensando'],
  ['speaking', 'falando'],
  ['asking', 'perguntando'],
  ['acting', 'agindo'],
]

export function TopBar() {
  const a = useAssistant()
  const view = useView()
  const clock = useRef<HTMLSpanElement>(null)
  const net = useRef<HTMLSpanElement>(null)
  const last = useRef('')
  useDraw(() => {
    const t = clockAt(a.now)
    if (t === last.current) return
    last.current = t
    if (clock.current) clock.current.textContent = t
    if (net.current) net.current.textContent = '08:00 JST'
  })
  return (
    <div className="jv-top jv-zone" data-part="bar">
      <span className="jv-brand">
        <StarloomMark height={13} />
        <b>JARVIS CEO</b>
        <i data-on={view.phase !== 'standby'} />
        {view.phase === 'standby' ? 'prontidão' : 'online'}
      </span>
      <span className="jv-top__mid">
        <span ref={clock}>09:41:07</span>
        <span>seg 28 dez 2026</span>
        <span>Toyokawa · Japão</span>
      </span>
      <span className="jv-top__end">
        <span>
          CEO <b ref={net}>08:00 JST</b>
        </span>
        <span>
          dados <b>28/12</b>
        </span>
        <span data-bad={view.deploy !== 'ok'}>
          bloqueios <b>{view.deploy === 'ok' ? 0 : 1}</b>
        </span>
        <span className="jv-power" aria-label="power 84%">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </span>
    </div>
  )
}

/** Four small readouts round the core: what it is doing, what it hears, what it calls. */
export function Readouts() {
  const a = useAssistant()
  const view = useView()
  const scope = useRef<SVGPathElement>(null)
  const db = useRef<HTMLElement>(null)
  const tokens = useRef<HTMLElement>(null)
  const heat = useRef<(SVGRectElement | null)[]>([])
  const heard = useRef<number[]>(Array.from({ length: 64 }, () => 0))
  const due = useRef(0)
  useDraw((dt) => {
    due.current += dt * 60
    while (due.current >= 1) {
      due.current -= 1
      heard.current.push(a.core.level)
      heard.current.shift()
    }
    let d = ''
    heard.current.forEach((v, i) => {
      const h = 0.6 + v * 15 * (0.45 + 0.55 * hash(i + Math.floor(a.now * 60)))
      d += `M${(i * 1.9 + 0.5).toFixed(1)} ${(18 - h).toFixed(1)}V${(18 + h).toFixed(1)}`
    })
    scope.current?.setAttribute('d', d)
    if (db.current) db.current.textContent = a.core.level > 0.02 ? `${(-42 + a.core.level * 36).toFixed(1)} dB` : 'silêncio'
    if (tokens.current) tokens.current.textContent = String(Math.round(18 + a.core.think * 214 + a.core.level * 96))
    heat.current.forEach((el, i) => el && el.setAttribute('opacity', (0.08 + 0.92 * Math.max(0, a.load * 1.5 * hash(i * 3.3 + Math.floor(a.now * 7 + hash(i) * 7)) - 0.12)).toFixed(2)))
  })
  return (
    <>
      <div className="jv-mini jv-zone" data-at="tl" data-part="mini">
        <h3>estado</h3>
        <ol className="jv-phases">
          {PHASES.map(([id, label]) => (
            <li key={id} data-on={view.phase === id || (id === 'listening' && view.phase === 'ready')}>
              {label}
            </li>
          ))}
        </ol>
      </div>
      <div className="jv-mini jv-zone" data-at="tr" data-part="mini">
        <h3>
          atenção <em>objetivo · métrica</em>
        </h3>
        <svg width="122" height="68" aria-hidden>
          {Array.from({ length: 112 }, (_, i) => (
            <rect key={i} ref={(el) => void (heat.current[i] = el)} x={(i % 14) * 8.7} y={Math.floor(i / 14) * 8.5} width="7" height="6.8" rx="1.2" />
          ))}
        </svg>
        <p>
          <em ref={tokens}>18</em> foco
        </p>
      </div>
      <div className="jv-mini jv-zone" data-at="bl" data-part="mini">
        <h3>
          voz <em ref={db}>silêncio</em>
        </h3>
        <svg width="122" height="36" aria-hidden>
          <path ref={scope} className="jv-scope" />
        </svg>
      </div>
      <div className="jv-mini jv-zone" data-at="br" data-part="mini">
        <h3>chamadas</h3>
        <ul className="jv-calls">
          {view.calls.slice(-4).map((c) => (
            <li key={c.n}>
              <b>{c.name}</b>
              <span>→ {c.result}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

/** The large figure under the core, the sentence being said, the question and the line to type in. */
export function Dialogue({ mark }: { mark?: ReactNode }) {
  const a = useAssistant()
  const view = useView()
  const words = useRef<(HTMLSpanElement | null)[]>([])
  const caption = view.caption
  useDraw(() => {
    caption?.words.forEach((w, i) => {
      const el = words.current[i]
      if (!el) return
      const state = a.spoken < w.at ? 'next' : a.spoken < w.end + 0.06 ? 'now' : 'said'
      if (el.dataset.s !== state) el.dataset.s = state
    })
  })
  return (
    <div className="jv-dialogue jv-zone" data-part="dialogue">
      <div className="jv-readout" data-tone={view.readout?.tone} data-on={!!view.readout}>
        {view.readout && (
          <div key={view.readout.label + (view.readout.tone === 'plain' && view.deploy === 'rolling' ? '' : view.readout.value)}>
            <span>{view.readout.label}</span>
            <strong>{view.readout.value}</strong>
            <em>{view.readout.note}</em>
          </div>
        )}
      </div>
      <p className="jv-caption" data-who={caption?.who} aria-live="polite">
        {caption && (
          <span key={caption.n} className="jv-caption__line">
            {caption.words.map((w, i) => (
              <span key={i} ref={(el) => void (words.current[i] = el)} data-s="next" data-key={!!w.key}>
                {w.text}{' '}
              </span>
            ))}
          </span>
        )}
      </p>
      <div className="jv-foot">
        {mark && <div className="jv-mark">{mark}</div>}
        <Command />
      </div>
    </div>
  )
}

// the browser's own speech recognition (Chrome, Safari); without it the microphone button is not shown
interface Recogniser {
  lang: string
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
const recogniser = (): (new () => Recogniser) | undefined => {
  const w = window as unknown as Record<string, new () => Recogniser>
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

function Command() {
  const a = useAssistant()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const session = useRef<{ stop: () => void } | null>(null)
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => {
    current.current?.abort()
    session.current?.stop()
  }, [])
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('caju:listening', { detail: open }))
  }, [open])
  /** Open the microphone: its level drives the core, its words end up in the line, the last ones are sent. */
  const listen = async () => {
    if (session.current) return session.current.stop()
    current.current?.abort()
    const turn = new AbortController()
    current.current = turn
    const { signal } = turn
    window.dispatchEvent(new Event('caju:interrupt'))
    a.listenTo(() => 0)
    a.listenTo(null)
    a.sounds.unlock()
    const Recognition = recogniser()
    const { onTranscribe } = a.options
    if (!Recognition && !onTranscribe)
      return window.dispatchEvent(
        new CustomEvent('caju:mic-error', { detail: 'Reconhecimento de voz não suportado neste navegador — abre no Chrome para falar.' }),
      )
    let stream: MediaStream | null = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      return window.dispatchEvent(
        new CustomEvent('caju:mic-error', { detail: 'Microfone bloqueado: permite o microfone no navegador e toca Falar de novo.' }),
      )
    }
    if (signal.aborted) return stream.getTracks().forEach(t => t.stop())
    const audio = new AudioContext()
    const meter = audio.createAnalyser()
    meter.fftSize = 512
    audio.createMediaStreamSource(stream).connect(meter)
    const wave = new Float32Array(meter.fftSize)
    const level = () => {
      meter.getFloatTimeDomainData(wave)
      return Math.min(1, Math.sqrt(wave.reduce((s, v) => s + v * v, 0) / wave.length) * 7)
    }
    a.listenTo(level)
    let closed = false
    const close = () => {
      if (closed) return
      closed = true
      session.current = null
      setOpen(false)
      stream?.getTracks().forEach((t) => t.stop())
      void audio.close()
      a.listenTo(null)
      setText('')
    }
    if (onTranscribe && typeof MediaRecorder !== 'undefined') {
      const tape = new MediaRecorder(stream)
      const parts: Blob[] = []
      const began = performance.now()
      let spoke = 0
      // it ends by itself: 1.2 s after the last word, or after 15 s
      const watch = window.setInterval(() => {
        const now = performance.now()
        if (level() > 0.12) spoke = now
        if ((spoke && now - spoke > 1200) || now - began > 15000) session.current?.stop()
      }, 80)
      tape.ondataavailable = (e) => parts.push(e.data)
      tape.onstop = () => {
        window.clearInterval(watch)
        close()
        if (!spoke || signal.aborted) return
        onTranscribe(new Blob(parts, { type: tape.mimeType }), signal).then(
          (words) => {
            if (signal.aborted || !words.trim()) return
            window.dispatchEvent(new CustomEvent('caju:heard', { detail: words.trim() }))
          },
          () => !signal.aborted && window.dispatchEvent(new CustomEvent('caju:mic-error', { detail: 'VoiceStudio sem transcrição. Tenta de novo.' })),
        )
      }
      session.current = { stop: () => tape.state !== 'inactive' && tape.stop() }
      setOpen(true)
      tape.start()
      return
    }
    if (!Recognition) return close()
    const r = new Recognition()
    let heard = ''
    r.lang = 'pt-BR'
    r.interimResults = true
    r.onresult = (e) => {
      const results = Array.from(e.results)
      heard = results.filter(x => x.isFinal).map(x => x[0].transcript).join(' ')
      setText(results.map(x => x[0].transcript).join(' '))
    }
    r.onerror = (e) => {
      if (closed || signal.aborted) return
      heard = ''
      if (e.error && e.error !== 'aborted')
        window.dispatchEvent(
          new CustomEvent('caju:mic-error', {
            detail:
              e.error === 'not-allowed'
                ? 'Microfone bloqueado: permite o microfone no navegador e toca Falar de novo.'
                : 'Não consegui ouvir — toca Falar e fala de novo, perto do microfone.',
          }),
        )
    }
    r.onend = () => {
      if (closed) return
      close()
      if (!signal.aborted && heard.trim())
        window.dispatchEvent(new CustomEvent('caju:heard', { detail: heard.trim() }))
    }
    session.current = r
    setOpen(true)
    r.start()
  }
  useEffect(() => {
    const onListen = () => void listen()
    window.addEventListener('caju:listen', onListen)
    return () => window.removeEventListener('caju:listen', onListen)
  })
  // Sem barra residual (Max 29/12): só a transcrição ao vivo, sem fundo/campo.
  if (!open || !text) return null
  return (
    <p className="jv-heard" aria-live="polite">
      “{text}”
    </p>
  )
}

/** The last 24 hours, a quarter of an hour per cell and a row per service. */
export function DayStrip() {
  const a = useAssistant()
  const view = useView()
  const sum = useRef<HTMLSpanElement>(null)
  useDraw(() => {
    if (!sum.current) return
    const n = Math.floor(a.now * 5)
    const text = Array.from({ length: 6 }, (_, i) => Math.floor(hash(n + i * 7) * 65536).toString(16).padStart(4, '0')).join(' ')
    if (sum.current.textContent !== text) sum.current.textContent = text
  })
  const failed = 73 // 04:12, seen from 09:41
  return (
    <div className="jv-strip jv-zone" data-part="bar">
      <span className="jv-strip__label">últimas 24 h</span>
      <svg width="1130" height="26" aria-hidden>
        {SERVICES.map((s, r) => (
          <g key={s.id}>
            {Array.from({ length: 96 }, (_, i) => {
              const bad = r === SERVICES.length - 1 && i >= failed
              return <rect key={i} x={i * 11.8} y={r * 4.4} width="10.4" height="3" rx="0.8" data-bad={bad && (view.deploy !== 'ok' || i < 95)} data-old={view.deploy === 'ok'} opacity={bad ? 1 : 0.16 + 0.5 * hash(i * 1.7 + r * 41)} />
            })}
          </g>
        ))}
      </svg>
      <span className="jv-strip__sum" ref={sum} />
    </div>
  )
}
