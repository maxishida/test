/**
 * Dados da empresa do Max: fonte única sync-data.json, gerado do SUMARIO/CEO/logs pela rotina CEO 08:00 JST (sincronização Caju/Jarvis web, Max 29/12/2026).
 * Painel de leitura: nenhum número aqui é ao vivo. Atualizar a partir do SUMARIO/CEO, nunca inventar.
 * Adaptado de iayushch/jarvis-ai-react (crédito ao autor original; ver README).
 */
import SYNC from './sync-data.json'

export { SYNC }
export type PanelId = 'log' | 'services' | 'compute' | 'revenue' | 'visitors' | 'today'

export interface Service {
  id: string
  name: string
  note: string
  /** Indicador curto da frente (não é latência). */
  ms: number
}

/** Um anel do núcleo por ambiente, de dentro para fora. O último é o bloqueio atual. */
export const SERVICES: Service[] = SYNC.ambientes
export const DEPLOY = SERVICES.length - 1

export const RELEASE = { bad: 'sem Hotlink', good: 'com Hotlink', failedAt: '29/12' }

/** Receita realizada em 28/12/2026: zero, sem maquiagem. */
export const REVENUE = SYNC.receita.reais
export const REVENUE_YESTERDAY = 0
/** Seguidores @codecomunitygta6 em 28/12/2026. */
export const VISITORS = SYNC.gta.seguidores
export const GTA_VIEWS_WEEK = SYNC.gta.viewsSemana
export const GTA_INTERACTIONS = SYNC.gta.interacoes
export const GTA_GOAL_FOLLOWERS = SYNC.gta.metaSeguidores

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

export const AGENDA = SYNC.agenda

/** Plano para destravar o funil, passo a passo. `share` = quanto do anel volta a ficar inteiro. */
export const STEPS: { source: string; text: string; seconds: number; share: number }[] = SYNC.passos
export const STUCK_AT = 2

export const rupees = (n: number) => Math.round(n).toLocaleString('pt-BR')
export const thousands = (n: number) => Math.round(n).toLocaleString('pt-BR')
