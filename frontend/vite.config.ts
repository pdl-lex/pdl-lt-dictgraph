import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Kein `base`: das Werkzeug läuft unter einer eigenen Subdomain
// (dictgraph.tools.lexoterm.de), nicht unter einem Unterpfad. Das frühere
// base: '/wbgraph/' passte zu keinem Deployment und machte relative fetch()-
// Aufrufe vom Zufall abhängig.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
})
