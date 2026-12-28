import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Jarvis } from './jarvis'
import { services } from './services'

/** Só voz (Max, 28/12): núcleo limpo, microfone elegante embaixo, status discreto. */
function App() {
  const [voice, setVoice] = useState('Voz: conferindo Jarvis PT…')
  const [listening, setListening] = useState(false)
  useEffect(() => {
    fetch('/api/voice/status')
      .then((r) => r.json())
      .then((s) =>
        setVoice(
          s.jarvis
            ? 'Jarvis PT · VoiceStudio'
            : 'Voz do navegador PT-BR · Jarvis PT offline',
        ),
      )
      .catch(() => setVoice('Voz do navegador PT-BR · Jarvis PT offline'))
    const onState = (e: Event) => setListening(Boolean((e as CustomEvent).detail))
    window.addEventListener('caju:listening', onState)
    return () => window.removeEventListener('caju:listening', onState)
  }, [])
  return (
    <>
      <Jarvis look="violet" {...services} />
      <div className="caju-voicebar">
        <p className="caju-voice">
          {voice} · <a href="/api/voice/key">chave pública Jarvis</a>
        </p>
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
