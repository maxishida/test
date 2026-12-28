import type { JarvisProps } from './jarvis'

/**
 * LLM/TTS/STT externos desligados nesta adaptação: nenhuma chave, nenhuma rota /api exposta.
 * Voz = reconhecimento e síntese do próprio navegador (pt-BR). Jarvis PT via VoiceStudio entra
 * numa fase futura, só com GPU ativa e aprovação do Max.
 */
export const services: Pick<JarvisProps, 'onAsk' | 'onSpeak' | 'onTranscribe'> = {}
