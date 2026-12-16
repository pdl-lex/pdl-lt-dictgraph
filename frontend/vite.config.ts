import { defineConfig } from 'vite'
import pkg from './package.json' with { type: 'json' }
import react from '@vitejs/plugin-react'
import type { ServerResponse } from 'node:http'

// Kein `base`: das Werkzeug läuft unter einer eigenen Subdomain
// (dictgraph.tools.lexoterm.de), nicht unter einem Unterpfad. Das frühere
// base: '/wbgraph/' passte zu keinem Deployment und machte relative fetch()-
// Aufrufe vom Zufall abhängig.
export default defineConfig({
  // Versionsnummer aus package.json (einzige Quelle), s. pdl-lib-design/KONVENTIONEN.md §2
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        // 127.0.0.1 statt "localhost": Node löst localhost unter Windows zuerst
        // als ::1 auf, uvicorn lauscht aber nur auf IPv4.
        target: 'http://127.0.0.1:8000',
        // Läuft das Backend nicht, antwortet Vite sonst mit einem nackten 500
        // ohne Körper — jeder Upload, der Katalog und die Datenbank sehen dann
        // aus wie eigene Serverfehler. Dieser Handler läuft vor dem von Vite
        // und schreibt eine lesbare Meldung im Format der API ({detail}).
        configure: (proxy) => {
          proxy.on('error', (err, _req, res) => {
            const response = res as ServerResponse;
            if (!('writeHead' in response) || response.headersSent) return;
            response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
            response.end(JSON.stringify({
              detail: `Das Backend ist nicht erreichbar (127.0.0.1:8000, ${(err as NodeJS.ErrnoException).code ?? err.message}). `
                + 'Im Repository starten: uv run uvicorn pdl_lt_dictgraph.api.main:app --reload',
            }));
          });
        },
      },
    },
  },
})
