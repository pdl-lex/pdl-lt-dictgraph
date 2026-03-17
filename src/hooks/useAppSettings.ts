// Application settings — loaded from public/settings.json at runtime
// Edit public/settings.json to configure limits without rebuilding.

import { useState, useEffect } from 'react';

export interface AppSettings {
  maxFileSizeMB: number;
  maxTotalEdges: number;
  /** true = hard block (demo VM), false = warning + user confirmation (local) */
  strictLimits: boolean;
}

const DEFAULTS: AppSettings = {
  maxFileSizeMB: 20,
  maxTotalEdges: 100000,
  strictLimits: false,
};

export function useAppSettings(): AppSettings {
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS);

  useEffect(() => {
    fetch('settings.json')
      .then((r) => r.json())
      .then((data: Partial<AppSettings>) => setSettings({ ...DEFAULTS, ...data }))
      .catch(() => {/* settings.json not found — use defaults */});
  }, []);

  return settings;
}
