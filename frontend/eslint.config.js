// Die Konfiguration fehlte bisher, obwohl `npm run lint` deklariert und alle
// Abhängigkeiten vorhanden waren — das Skript scheiterte also immer.
// Vorlage: pdl-lt-adlorg/eslint.config.js.

import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
  },
  {
    // Diese Dateien exportieren absichtlich Komponenten *und* Helfer:
    // die Bausteinbibliothek ihre Stilkonstanten (cardStyle, inputStyle),
    // widgets.tsx die Tastenkürzel-Helfer (IS_MAC, kc) und der Zustand seinen
    // Hook (useWorkbench). Die Regel betrifft allein den Hot-Reload-Komfort
    // im Entwicklungsmodus, nicht die Richtigkeit — sie dafür in drei
    // künstliche Dateien aufzuteilen, verschlechtert den Code.
    files: ['src/design/ui.tsx', 'src/design/widgets.tsx', 'src/state/workbench.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
