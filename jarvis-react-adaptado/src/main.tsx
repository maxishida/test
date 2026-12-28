import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Jarvis } from './jarvis'
import { services } from './services'

interface VoiceKey {
  publicKeyHex: string
  publicKeySpkiBase64: string
  persistent: boolean
  profile: string
  passo: string
}

/** Só voz (Max, 28–29/12): núcleo limpo, um microfone centralizado embaixo,
 *  status em linha própria e registro da chave pública com instrução na tela.
 *  Falar funciona com a voz do navegador mesmo sem o Jarvis PT registrado;
 *  Jarvis PT só entra com chave registrada no VoiceStudio + GPU pronta. */
function App() {
  const [voice, setVoice] = useState('Voz: conferindo Jarvis PT…')
  const [jarvisOn, setJarvisOn] = useState(false)
  const [listening, setListening] = useState(false)
  const [micError, setMicError] = useState('')
  const [keyOpen, setKeyOpen] = useState(false)
  const [key, setKey] = useState<VoiceKey | null>(null)
  const [keyError, setKeyError] = useState('')
  const [copied, setCopied] = useState('')

  useEffect(() => {
    fetch('/api/voice/status')
      .then((r) => r.json())
      .then((s) => {
        setJarvisOn(Boolean(s.jarvis))
        setVoice(
          s.jarvis
            ? 'Jarvis PT ativo · VoiceStudio'
            : 'Voz do navegador PT-BR ativa · Jarvis PT offline',
        )
      })
      .catch(() => setVoice('Voz do navegador PT-BR ativa · Jarvis PT offline'))
    const onState = (e: Event) => {
      setListening(Boolean((e as CustomEvent).detail))
      if ((e as CustomEvent).detail) setMicError('')
    }
    const onMicError = (e: Event) => setMicError(String((e as CustomEvent).detail ?? ''))
    window.addEventListener('caju:listening', onState)
    window.addEventListener('caju:mic-error', onMicError)
    return () => {
      window.removeEventListener('caju:listening', onState)
      window.removeEventListener('caju:mic-error', onMicError)
    }
  }, [])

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
      <Jarvis look="violet" {...services} />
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
        <p className="caju-hint">Diga “atualizar”, “receita”, “GTA” ou “ambientes”</p>
        <p className="caju-credit">Jarvis CEO · dados 28/12/2026 · conceito: iayushch/jarvis-ai-react</p>
      </div>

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
              <b>{key?.profile ?? 'Jarvis PT - teste 5s / da278cfe'}</b>. Enquanto isso, o botão Falar já
              funciona com a voz do navegador PT-BR.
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
