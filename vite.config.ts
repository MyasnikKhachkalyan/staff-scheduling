import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

const SERVICE = process.env.ROTA_SERVICE ?? 'http://localhost:8000'

export default defineConfig({
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  server: {
    /*
      Proxied rather than called cross-origin, so the browser sees one origin: the session
      cookie needs no CORS exemption and no SameSite special-casing, and the CSRF header is
      a same-origin header like any other. `ws: true` because subscriptions share the path.
    */
    proxy: {
      '/graphql': { target: SERVICE, changeOrigin: true, ws: true },
      '/health': { target: SERVICE, changeOrigin: true },
    },
  },
})
