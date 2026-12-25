import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Cross-origin isolation. ONNX Runtime (behind Kokoro TTS) only gets
// SharedArrayBuffer — and therefore multi-threaded WASM — on a cross-origin
// isolated page. Without it Kokoro falls back to a single thread.
//
// `require-corp` rather than `credentialless`: Safari implements COEP but has
// never supported the `credentialless` value, so on every iPad the isolation
// silently failed and Kokoro ran single-threaded. `require-corp` is supported
// in Safari 15.2+, at the cost of every cross-origin subresource having to opt
// in with `Cross-Origin-Resource-Policy` — the FastAPI backend on :8000 is a
// different origin to this dev server, so it stamps that header on all
// responses (see CORPMiddleware in src/server.py). Without that the MJPEG
// <img> streams go blank.
const CROSS_ORIGIN_ISOLATION = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },   // the voice worker loads its model code on demand
  optimizeDeps: {
    exclude: ['kokoro-js'],
  },
  // `preview` needs these too — they used to be set on `server` only, so a
  // production build lost isolation entirely regardless of browser.
  server: { headers: CROSS_ORIGIN_ISOLATION },
  preview: { headers: CROSS_ORIGIN_ISOLATION },
})
