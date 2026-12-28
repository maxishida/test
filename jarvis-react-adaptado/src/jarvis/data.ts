/**
 * Dados da empresa do Max, datados de 28/12/2026 (relatório CEO 08:00 JST + reunião pesquisa/marketing/CEO).
 * Painel de leitura: nenhum número aqui é ao vivo. Atualizar a partir do SUMARIO/CEO, nunca inventar.
 * Adaptado de iayushch/jarvis-ai-react (crédito ao autor original; ver README).
 */
export type PanelId = 'log' | 'services' | 'compute' | 'revenue' | 'visitors' | 'today'

export interface Service {
  id: string
  name: string
  note: string
  /** Indicador curto da frente (não é latência). */
  ms: number
}

/** Um anel do núcleo por ambiente, de dentro para fora. O último é o bloqueio atual. */
export const SERVICES: Service[] = [
  { id: 'gta', name: 'GTA', note: '17 seg · 94 views/sem', ms: 17 },
  { id: 'novelinha', name: 'Novelinha', note: 'Ep.1 QA 9,3 · 30/12', ms: 93 },
  { id: 'mercari', name: 'Mercari', note: 'margem est. +¥2.800', ms: 28 },
  { id: 'lowticket', name: 'Low ticket', note: 'pronto · R$27 x R$37', ms: 27 },
  { id: 'funil', name: 'Funil', note: 'aguarda Hotlink', ms: 42 },
  { id: 'prompthub', name: 'PromptHub', note: '42 posts · não linkado', ms: 0 },
]
export const DEPLOY = SERVICES.length - 1

export const RELEASE = { bad: 'não linkado', good: 'linkado', failedAt: '28/12' }

/** Receita realizada em 28/12/2026: zero, sem maquiagem. */
export const REVENUE = 0
export const REVENUE_YESTERDAY = 0
/** Seguidores @codecomunitygta6 em 28/12/2026. */
export const VISITORS = 17
export const GTA_VIEWS_WEEK = 94
export const GTA_INTERACTIONS = 0
export const GTA_GOAL_FOLLOWERS = 25

/** Série do gráfico de receita: zero realizado, linha reta honesta. */
export const HOURS: number[][] = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0))
export const YESTERDAY: number[] = Array.from({ length: 24 }, () => 0)

export interface City {
  name: string
  at: [lon: number, lat: number]
  people: number
}
/** Pontos de operação/audiência no globo. `people` é só peso visual do ponto. */
export const CITIES: City[] = [
  { name: 'Toyokawa · Japão', at: [137.4, 34.8], people: 100 },
  { name: 'São Paulo · Brasil', at: [-46.6, -23.5], people: 80 },
  { name: 'Maringá · Brasil', at: [-51.9, -23.4], people: 60 },
]

export const AGENDA = [
  { at: '29/12', what: 'Checkpoint + H1 21h BRT', who: 'GTA' },
  { at: '30/12', what: 'Novelinha Ep.1 21h BRT', who: 'GTA' },
  { at: '31/12', what: 'Meta: 25 seg · 10 interações', who: 'GTA' },
  { at: '03/01', what: 'Relatório Mercari + lab', who: 'domingo' },
]

/** Plano para destravar o funil, passo a passo. `share` = quanto do anel volta a ficar inteiro. */
export const STEPS: { source: string; text: string; seconds: number; share: number }[] = [
  { source: 'max', text: 'linkar @ishidamaxprompthub', seconds: 0.55, share: 0.15 },
  { source: 'max', text: 'afiliar e mandar o Hotlink', seconds: 0.6, share: 0.3 },
  { source: 'caju', text: 'página ponte + UTM no ar', seconds: 0.75, share: 0.45 },
  { source: 'caju', text: 'publicar 42 posts · 6/dia', seconds: 0.6, share: 0.6 },
  { source: 'caju', text: 'conteúdo demonstração 14 dias', seconds: 0.65, share: 0.75 },
  { source: 'ceo', text: 'medir clique → conversa → venda', seconds: 0.6, share: 0.9 },
  { source: 'ceo', text: 'primeira venda real no CEO 08:00', seconds: 0.55, share: 1 },
]
export const STUCK_AT = 2

export const rupees = (n: number) => Math.round(n).toLocaleString('pt-BR')
export const thousands = (n: number) => Math.round(n).toLocaleString('pt-BR')
