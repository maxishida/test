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

const EVENTS: [string, string, string, Tone][] = [
  ['gta', 'grade 12h/18h/19h/21h BRT agendada', 'ok', 'good'],
  ['novelinha', 'Ep.1 v4 adulta QA 9,3 aprovada', '30/12', 'good'],
  ['gta', 'H1 A/B visível pronto QA 9,1', '29/12', 'good'],
  ['mercari', 'garimpo noite: skeleton + 429', '0 novos', 'warn'],
  ['mercari', 'QA de links ativo skill + crons', 'ok', 'good'],
  ['ceo', 'relatório 08:00 JST entregue', '¥0/R$0', 'plain'],
  ['funil', 'estrutura pronta, aguarda Hotlink', 'espera', 'warn'],
  ['lowticket', 'CONTEÚDO PRONTO 30D QA 8,6', 'pronto', 'good'],
  ['dashboard', 'Jarvis CEO mobile live na Render', 'live', 'good'],
  ['roadmap', 'fase 1: fazer dar certo', 'ativo', 'plain'],
]

/** Registro da operação: eventos reais de 28/12/2026 em rotação, sem tráfego inventado. */
export function traffic(n: number, seconds: number, broken: boolean): LogLine {
  const line = (source: string, text: string, result: string, tone: Tone = 'plain'): LogLine => ({ n, time: clockAt(seconds), source, text, result, tone })
  if (broken && n % 13 === 6) return line('prompthub', '@ishidamaxprompthub não linkado', 'TRAVADO', 'bad')
  const [source, text, result, tone] = pick(EVENTS, n + 1)
  return line(source, text, result, tone)
}
