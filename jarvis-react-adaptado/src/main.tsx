import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Jarvis, type JarvisHandle } from './jarvis'
import { services } from './services'

/** Barra de comandos por toque (mobile-first): botões grandes fora do palco escalado. */
function App() {
  const jarvis = useRef<JarvisHandle>(null)
  const ask = (text: string) => jarvis.current?.ask(text)
  const [voice, setVoice] = useState('Voz: conferindo Jarvis PT…')
  useEffect(() => {
    fetch('/api/voice/status')
      .then((r) => r.json())
      .then((s) =>
        setVoice(
          s.jarvis
            ? 'Voz: Jarvis PT (VoiceStudio)'
            : 'Voz: navegador PT-BR — Jarvis PT offline (registrar chave + ligar GPU)',
        ),
      )
      .catch(() => setVoice('Voz: navegador PT-BR — Jarvis PT offline'))
  }, [])
  return (
    <>
      <Jarvis ref={jarvis} look="violet" {...services} />
      <nav className="caju-touchbar" aria-label="Comandos do Jarvis">
        <button type="button" onClick={() => ask('atualizar')}>Atualizar</button>
        <button type="button" onClick={() => ask('receita')}>Receita</button>
        <button type="button" onClick={() => ask('gta')}>GTA</button>
        <button type="button" onClick={() => ask('ambientes')}>Ambientes</button>
        <button type="button" onClick={() => jarvis.current?.sleep()}>Parar</button>
      </nav>
      <p className="caju-voice">
        {voice} · <a href="/api/voice/key">chave pública Jarvis</a>
      </p>
      <p className="caju-credit">Jarvis CEO · dados 28/12/2026 · conceito original: iayushch/jarvis-ai-react</p>
      <p className="caju-rotate">Gire o celular para ver os painéis inteiros</p>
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
