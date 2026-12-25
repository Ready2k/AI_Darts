import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The page friends open on their phones. Built on its own, because phones never
// reach Vite or the main app: src/party.py serves this folder to them.
export default defineConfig({
  plugins: [react()],
  publicDir: false,   // the crowd recordings are megabytes and phones are silent
  build: { outDir: 'dist-phone', rolldownOptions: { input: 'phone.html' } },
})
