import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Sem proxy de /api: LLM/TTS/STT externos desligados nesta adaptação.
export default defineConfig({
  plugins: [react()],
})
