export type Agent = 'Caju' | 'Dot'
export interface Entry { de: string; em: string; texto: string; id: string }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function routeVoice(raw: string) {
  const text = raw.trim().replace(/^(?:ei[,\s]+)?(?:jarvis[,\s:.-]+)?/i, '')
  const match = /^(caju|dot)\b[,\s:.-]*(.*)$/is.exec(text)
  if (!match) return { kind: 'logs', text } as const
  const agent: Agent = match[1].toLowerCase() === 'dot' ? 'Dot' : 'Caju'
  const task = match[2].trim()
  if (!task || /^(?:(?:e|ou)\s+)?(?:caju|dot)\b/i.test(task) || task.length > 500)
    return { kind: 'invalid' } as const
  return { kind: 'task', agent, text: task } as const
}

// Only microphone transcripts enter routeVoice. Agent outputs are inert text.
export function readLogs(query: string, logs: Entry[], events: string[][], date: string, online: boolean) {
  const words = norm(query)
  const actor = /\b(muse|codex|dot|caju)\b/.exec(words)?.[1]
  const topic = /\b(gta|receita|mercari|funil|hotlink|novelinha|vendas|bloqueio)\b/.exec(words)?.[1]
  const relevant = (s: string) => !topic || norm(s).includes(topic)
  const entries = logs.filter(e => (!actor || norm(e.de) === actor) && relevant(e.texto)).slice(-3).reverse()
  if (entries.length) return entries.map(e => {
    const when = new Date(e.em).toLocaleString('pt-BR', {timeZone:'Asia/Tokyo',dateStyle:'short',timeStyle:'short'})
    return e.de + ', ' + when + '. ' + e.texto
  }).join(' ').slice(0, 990)
  if (actor) return online ? 'Sem registros de ' + actor + ' nesta sessão.' : 'Não consegui consultar os registros dos agentes.'
  const lines = events.filter(row => relevant(row.join(' '))).slice(0, 3)
  return 'Painel de ' + date + '. ' + (lines.map(([source, line]) => source + '. ' + line).join('. ') || 'Sem registros para esse assunto.')
}
