import SYNC from './sync-data.json'

export type Tone = 'plain' | 'good' | 'warn' | 'bad' | 'step'
export interface LogLine {
  n: number
  time: string
  source: string
  text: string
  result: string
  tone: Tone
  mark?: boolean
}

const hash = (n: number) => {
  const s = Math.sin(n * 78.233) * 43758.5453
  return s - Math.floor(s)
}
const pick = <T,>(list: readonly T[], n: number) => list[Math.floor(hash(n) * list.length)]

/** Relógio real do Japão (Asia/Tokyo). */
export const clockAt = (_seconds: number) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date())

const EVENTS = SYNC.eventos as [string, string, string, Tone][]

/** Registro da operação: eventos reais do sync-data.json em rotação, sem tráfego inventado. */
export function traffic(n: number, seconds: number, broken: boolean): LogLine {
  const line = (source: string, text: string, result: string, tone: Tone = 'plain'): LogLine => ({ n, time: clockAt(seconds), source, text, result, tone })
  if (broken && n % 13 === 6) return line('funil', 'aguarda Hotlink do Max', 'ESPERA', 'warn')
  const [source, text, result, tone] = pick(EVENTS, n + 1)
  return line(source, text, result, tone)
}
