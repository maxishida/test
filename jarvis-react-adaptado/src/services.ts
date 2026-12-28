import type { JarvisProps } from './jarvis'

/**
 * Voz Jarvis PT via endpoint gated do próprio servidor (/api/voice), que fala com o
 * VoiceStudio usando a chave Ed25519 dedicada do dashboard e exige o perfil exato
 * "Jarvis PT - teste 5s" / da278cfe. Sem GPU/registro/perfil, o endpoint responde 503
 * e o assistant cai para a voz do navegador PT-BR, nomeada na tela (main.tsx).
 * Nenhuma chave no frontend. LLM/STT externos seguem desligados.
 */
export const services: Pick<JarvisProps, 'onAsk' | 'onSpeak' | 'onTranscribe'> = {
  onSpeak: async (text: string) => {
    const res = await fetch('/api/voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    if (!res.ok) throw new Error(`voz Jarvis indisponível (${res.status})`)
    const blob = await res.blob()
    return URL.createObjectURL(blob)
  },
}
