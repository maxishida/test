import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Jarvis } from './jarvis'
import { services, transcribe } from './services'
import { SYNC } from './jarvis/data'
import { routeVoice, readLogs, type Agent, type Entry } from './routing'

interface Recado { destino?: Agent; id: string; em: string; via?: string; texto: string; status?: string }
interface Resposta { respondeA?: string; id?: string; em: string; de?: string; texto: string }
const SYNC_RESPOSTAS = ((SYNC as unknown as { respostasCaju?: Resposta[] }).respostasCaju ?? []) as Resposta[]

interface VoiceKey {
  publicKeyHex: string
  publicKeySpkiBase64: string
  persistent: boolean
  profile: string
  passo: string
}

function App() {
  const [voice, setVoice] = useState('Voz: conferindo Jarvis PT…')
  const [jarvisOn, setJarvisOn] = useState(false)
  const [studioMic, setStudioMic] = useState(false)
  const turn = useRef(0)
  const [listening, setListening] = useState(false)
  const [micError, setMicError] = useState('')
  const [keyOpen, setKeyOpen] = useState(false)
  const [key, setKey] = useState<VoiceKey | null>(null)
  const [keyError, setKeyError] = useState('')
  const [copied, setCopied] = useState('')
  const [recadosOpen, setRecadosOpen] = useState(false)
  const [recados, setRecados] = useState<Recado[]>([])
  const [respostas, setRespostas] = useState<Resposta[]>(SYNC_RESPOSTAS)
  const [sentNote, setSentNote] = useState('')
  const [recipient, setRecipient] = useState<Agent>('Caju')
  const [activity, setActivity] = useState<Entry[]>([])
  const [draft, setDraft] = useState('')

  useEffect(() => {
    let active = true
    let checking = false
    const refreshVoice = async () => {
      if (!active || checking || document.hidden) return
      checking = true
      try {
        const response = await fetch('/api/voice/status', {
          cache: 'no-store', signal: AbortSignal.timeout(90000),
        })
        if (!response.ok) throw new Error()
        const status = await response.json()
        if (!active) return
        setStudioMic(status.stt === true)
        setJarvisOn(status.jarvis === true || status.authenticated === true)
        const reason = String(status.detail || '')
        const hint = /login (401|403)/.test(reason) ? 'chave do painel sem autorização'
          : /GPU offline/.test(reason) ? 'aguardando conexão da GPU'
          : /gateway|503/.test(reason) ? 'sem conexão com o VoiceStudio'
          : /perfil/.test(reason) ? 'perfil de voz não confirmado'
          : 'estúdio indisponível'
        setVoice(status.jarvis === true ? 'Jarvis PT ativo · VoiceStudio' : 'VoiceStudio · somente texto · ' + hint)
      } catch {
        if (active) {
          setStudioMic(false)
          setJarvisOn(false)
          setVoice('VoiceStudio · somente texto · estúdio indisponível')
        }
      } finally { checking = false }
    }
    const onPlayback = (e: Event) => {
      const detail = String((e as CustomEvent).detail)
      setVoice(detail)
      if (detail.includes('GPU desconectada')) void refreshVoice()
    }
    window.addEventListener('caju:playback', onPlayback)
    const checkTimer = window.setInterval(refreshVoice, 30000)
    void refreshVoice()
    window.addEventListener('focus', refreshVoice)
    window.addEventListener('caju:heard', refreshVoice)
    document.addEventListener('visibilitychange', refreshVoice)
    const onState = (e: Event) => {
      micActive.current = Boolean((e as CustomEvent).detail)
      setListening(micActive.current)
      if ((e as CustomEvent).detail) setMicError('')
    }
    const onMicError = (e: Event) => setMicError(String((e as CustomEvent).detail ?? ''))
    const interrupt = () => {
      turn.current++
      for (const [id, via] of awaiting.current) {
        if (via === 'voz') awaiting.current.delete(id)
      }
      setSentNote('')
    }
    window.addEventListener('caju:interrupt', interrupt)
    const onHeard = async (e: Event) => {
      setMicError('')
      const route = routeVoice(String((e as CustomEvent).detail ?? ''))
      if (route.kind === 'invalid') return setMicError('Diga um destinatário e uma tarefa de até 500 caracteres.')
      if (route.kind === 'task') return sendRecado(route.text, 'voz', route.agent)
      const generation = turn.current
      const entries = await fetch('/api/agents/logs', { cache:'no-store', signal:AbortSignal.timeout(3000) })
        .then(async r => r.ok ? await r.json() as Entry[] : null).catch(() => null)
      if (!active || generation !== turn.current || document.hidden) return
      const events = [
        ['receita', 'Receita realizada de ' + SYNC.receita.iene + ' ienes e ' + SYNC.receita.reais + ' reais'],
        ['bloqueio', SYNC.bloqueio.fala], ...SYNC.eventos,
      ]
      const answer = readLogs(route.text, entries ?? [], events, SYNC.coletadoEm, entries !== null)
      setSentNote(answer.slice(0, 150))
      speaker.current?.say(answer)
    }
    window.addEventListener('caju:listening', onState)
    window.addEventListener('caju:mic-error', onMicError)
    window.addEventListener('caju:heard', onHeard)
    return () => {
      active = false
      clearInterval(checkTimer)
      window.removeEventListener('caju:interrupt', interrupt)
      window.removeEventListener('caju:playback', onPlayback)
      window.removeEventListener("focus", refreshVoice)
      window.removeEventListener("caju:heard", refreshVoice)
      document.removeEventListener("visibilitychange", refreshVoice)
      window.removeEventListener('caju:listening', onState)
      window.removeEventListener('caju:mic-error', onMicError)
      window.removeEventListener('caju:heard', onHeard)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const speaker = useRef<import('./jarvis/Jarvis').JarvisHandle>(null)
  const awaiting = useRef(new Map<string, string>())
  const fetching = useRef(false)
  const micActive = useRef(false)
  const loadRecados = async () => {
    if (fetching.current) return
    fetching.current = true
    try {
      const r = await fetch('/api/caju/messages',{signal:AbortSignal.timeout(10000),cache:'no-store'})
      if (!r.ok) return
      const d = (await r.json()) as { messages: Recado[]; responses: Resposta[]; logs?: Entry[] }
      for (const reply of d.responses) {
        if (!reply.respondeA || !awaiting.current.has(reply.respondeA)) continue
        const spoken = awaiting.current.get(reply.respondeA) === 'voz'
        if (spoken && (document.hidden || micActive.current)) continue
        awaiting.current.delete(reply.respondeA)
        setSentNote((reply.de ?? 'Caju') + ': ' + reply.texto.slice(0, 150))
        if (spoken) speaker.current?.say(reply.texto)
      }
      setActivity(d.logs ?? [])
      setRecados(d.messages)
      setRespostas([...SYNC_RESPOSTAS, ...d.responses])
    } catch { /* mantém os recados no painel */ } finally { fetching.current = false }
  }
  useEffect(() => {
    const poll = () => {
      if (!document.hidden && (recadosOpen || awaiting.current.size)) void loadRecados()
    }
    const timer = window.setInterval(poll, 1500)
    document.addEventListener('visibilitychange', poll)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [recadosOpen, listening])

  const sendRecado = async (text: string, via: 'voz' | 'texto', destino: Agent) => {
    const texto = text.trim()
    if (!texto) return
    const generation = turn.current
    try {
      const r = await fetch('/api/caju/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ text: texto, via, destino }),
      })
      if (!r.ok) throw new Error(String(r.status))
      const data = await r.json()
      if (via === 'voz' && generation !== turn.current) return
      awaiting.current.set(data.message.id, via)
      window.setTimeout(() => {
        if (awaiting.current.delete(data.message.id)) setSentNote('Ainda sem resposta. Confira os recados mais tarde.')
      }, 300000)
      setSentNote('Na fila de ' + destino + ' · aguardando resposta…')
      void loadRecados()
    } catch {
      if (via === 'voz' && generation !== turn.current) return
      setSentNote(destino + ' indisponível. Não foi possível confirmar o envio.')
    }
  }
  const replay = (text: string) => {
    window.dispatchEvent(new Event('caju:interrupt'))
    speaker.current?.say(text)
  }
  const openKey = async () => {
    setKeyOpen(true)
    setKeyError('')
    if (key) return
    try {
      const r = await fetch('/api/voice/key', { headers: { Accept: 'application/json' } })
      if (!r.ok) throw new Error(String(r.status))
      setKey((await r.json()) as VoiceKey)
    } catch {
      setKeyError('Não consegui buscar a chave pública agora. Fecha e tenta de novo.')
    }
  }
  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
    } catch {
      setCopied('')
    }
  }

  return (
    <>
      <Jarvis ref={speaker} onTranscribe={studioMic ? transcribe : undefined} look="violet" {...services} />
      <div className="caju-voicebar">
        <p className="caju-voice" role="status">
          {voice}
          {!jarvisOn && (
            <>
              {' · '}
              <button type="button" className="caju-keylink" onClick={() => void openKey()}>
                chave pública Jarvis
              </button>
            </>
          )}
          {' · '}
          <button
            type="button"
            className="caju-keylink"
            onClick={() => {
              setRecadosOpen(true)
              void loadRecados()
            }}
          >
            recados e logs
          </button>
        </p>
        {micError && (
          <p className="caju-mic-error" role="alert">
            {micError}
          </p>
        )}
        <button
          type="button"
          className="caju-mic"
          data-on={listening}
          aria-label={listening ? 'Parar de ouvir' : 'Falar com o Jarvis'}
          onClick={() => window.dispatchEvent(new Event('caju:listen'))}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <rect x="9" y="2.5" width="6" height="11" rx="3" />
            <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5" />
          </svg>
          <span>{listening ? 'Ouvindo…' : 'Falar'}</span>
        </button>
        {sentNote && (
          <p className="caju-sent" role="status">
            {sentNote}
          </p>
        )}
        <p className="caju-hint">Diga “ler logs do Codex” ou “ler logs do Muse”. Para enviar uma tarefa, comece por “Caju” ou “Dot”.</p>
        <p className="caju-credit">Jarvis CEO · dados {SYNC.coletadoEm} · conceito: iayushch/jarvis-ai-react</p>
      </div>

      {recadosOpen && (
        <div className="caju-keysheet" role="dialog" aria-modal="true" aria-label="Recados e logs">
          <div className="caju-keycard">
            <button type="button" className="caju-keyclose" aria-label="Fechar" onClick={() => setRecadosOpen(false)}>
              ×
            </button>
            <h2>Recados e logs</h2>
            <p>
              Escolha o destino para enviar por texto. Por voz, diga o nome antes da tarefa. Os recados e registros desta sessão expiram se o servidor reiniciar.
            </p>
            <div className="caju-thread">
              {activity.slice().reverse().map(log => (
                <p key={log.id} className="caju-msg caju-msg--caju">
                  <b>{log.de} · registro</b> <span>{new Date(log.em).toLocaleString('pt-BR',{timeZone:'Asia/Tokyo'})}</span>
                  <br />{log.texto}
                  <button type="button" className="caju-keylink" disabled={listening} onClick={() => replay(log.texto)}>Ouvir</button>
                </p>
              ))}
              {respostas.map((r, i) => (
                <p key={r.id ?? `sync-${i}`} className="caju-msg caju-msg--caju">
                  <b>{r.de ?? 'Caju'}</b> <span>{r.em.slice(0, 10)}</span>
                  <br />
                  {r.texto}
                  <button type="button" className="caju-keylink" disabled={listening} onClick={() => replay(r.texto)}>Ouvir</button>
                </p>
              ))}
              {recados.length === 0 && <p className="caju-keynote">Nenhum recado na fila ainda. Toca Falar e fala comigo.</p>}
              {recados.map((m) => (
                <p key={m.id} className="caju-msg caju-msg--max">
                  <b>Max → {m.destino ?? 'Caju'}</b> <span>{m.em.slice(0, 16).replace('T', ' ')} · {m.via} · {m.status}</span>
                  <br />
                  {m.texto}
                </p>
              ))}
            </div>
            <div className="caju-draft">
              <select aria-label="Destino" className="caju-copy" value={recipient} onChange={e => setRecipient(e.target.value as Agent)}>
                <option>Caju</option>
                <option>Dot</option>
              </select>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={'Recado para ' + recipient}
                maxLength={500}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && draft.trim()) {
                    void sendRecado(draft, 'texto', recipient)
                    setDraft('')
                  }
                }}
              />
              <button
                type="button"
                className="caju-copy"
                onClick={() => {
                  if (!draft.trim()) return
                  void sendRecado(draft, 'texto', recipient)
                  setDraft('')
                }}
              >
                Enviar
              </button>
            </div>
            {sentNote && <p className="caju-sent" role="status">{sentNote}</p>}
          </div>
        </div>
      )}

      {keyOpen && (
        <div className="caju-keysheet" role="dialog" aria-modal="true" aria-label="Chave pública do Jarvis">
          <div className="caju-keycard">
            <button type="button" className="caju-keyclose" aria-label="Fechar" onClick={() => setKeyOpen(false)}>
              ×
            </button>
            <h2>Chave pública do Jarvis</h2>
            <p>
              Para o Jarvis PT falar aqui: <b>1)</b> copia a chave pública abaixo; <b>2)</b> registra ela no
              VoiceStudio como agente do dashboard; <b>3)</b> liga a GPU Kaggle e confirma o perfil{' '}
              <b>{key?.profile ?? 'Jarvis PT - teste 5s / da278cfe'}</b>. Enquanto isso, as respostas aparecem em texto.
            </p>
            {keyError && <p className="caju-mic-error">{keyError}</p>}
            {!key && !keyError && <p>Buscando a chave…</p>}
            {key && (
              <>
                <label>
                  Hex
                  <code>{key.publicKeyHex}</code>
                </label>
                <button type="button" className="caju-copy" onClick={() => void copy('hex', key.publicKeyHex)}>
                  {copied === 'hex' ? 'Copiada ✓' : 'Copiar chave hex'}
                </button>
                <label>
                  SPKI base64
                  <code>{key.publicKeySpkiBase64}</code>
                </label>
                <button type="button" className="caju-copy" onClick={() => void copy('spki', key.publicKeySpkiBase64)}>
                  {copied === 'spki' ? 'Copiada ✓' : 'Copiar SPKI base64'}
                </button>
                <p className="caju-keynote">
                  {key.passo} A chave privada nunca sai do servidor — aqui só aparece a pública.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
