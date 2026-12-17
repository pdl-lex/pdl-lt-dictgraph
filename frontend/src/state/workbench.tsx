// Zentraler Zustand: Sprache, Darstellung, gewählte Daten, geladener Graph.

import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  type ReactNode,
} from 'react';
import { usePinned } from '@pdl-lex/design';
import { ApiError, api } from '../api/client';
import type { Dataset, GraphMeta, Limits, RelationType } from '../api/types';
import { getTranslation, type Translations, type UILanguage } from '../config/i18n';
import {
  defaultDisplayConfig, endpointId, fromApi,
  type GraphData, type GraphDisplayConfig, type GraphThemeName, type LayoutType,
} from '../graph/types';

export type LayoutMode = 'left' | 'right' | 'bottom';
export type ModuleId = 'intro' | 'graph' | 'report';
export type Theme = 'light' | 'dark';

/** Ab welchem Mindestgrad der Server einen Graphen noch herausgibt, wird
 *  ausprobiert statt geraten: Bei einem zu großen Graphen antwortet er mit
 *  413 und dem Hinweis, den Mindestgrad zu erhöhen. */
const DEGREE_LADDER = [1, 2, 3, 5, 10];

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return allowed.includes(value as T) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}

interface WorkbenchValue {
  // Rahmen
  language: UILanguage;
  setLanguage: (l: UILanguage) => void;
  t: Translations;
  theme: Theme;
  toggleTheme: () => void;
  layout: LayoutMode;
  setLayout: (l: LayoutMode) => void;
  railPinned: boolean;
  toggleRail: () => void;
  panePinned: boolean;
  togglePane: () => void;
  activeModule: ModuleId;
  setActiveModule: (m: ModuleId) => void;
  dataDialogOpen: boolean;
  setDataDialogOpen: (open: boolean) => void;

  // Daten und Graph
  limits: Limits | null;
  dataset: Dataset | null;
  meta: GraphMeta | null;
  graph: GraphData;
  filtered: GraphData;
  display: GraphDisplayConfig;
  serverMinDegree: number;
  busy: string;
  progress: { done: number; total: number } | null;
  error: string;
  fileProblems: { filename: string; error: string | null }[];

  applyDataset: (dataset: Dataset) => void;
  buildGraph: (title?: string) => Promise<void>;
  loadGraphById: (id: string) => Promise<void>;
  reset: () => void;
  setError: (message: string) => void;

  // Anzeige
  toggleRelation: (type: RelationType) => void;
  setMinDegree: (value: number) => void;
  setShowLabels: (value: boolean) => void;
  setShowEdgeLabels: (value: boolean) => void;
  setGraphTheme: (name: GraphThemeName) => void;
  setGraphLayout: (value: LayoutType) => void;
}

const WorkbenchContext = createContext<WorkbenchValue | null>(null);

export function useWorkbench(): WorkbenchValue {
  const value = useContext(WorkbenchContext);
  if (!value) throw new Error('useWorkbench außerhalb des Providers');
  return value;
}

const EMPTY: GraphData = { nodes: [], edges: [] };

export function WorkbenchProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<UILanguage>(
    () => readStored('lt.language', ['de', 'en'] as const, 'de'));
  const [theme, setTheme] = useState<Theme>(
    () => readStored('lt.theme', ['light', 'dark'] as const, 'light'));
  const [layout, setLayoutState] = useState<LayoutMode>(
    () => readStored('lt.layout', ['left', 'right', 'bottom'] as const, 'left'));
  const [railPinned, toggleRail] = usePinned('lt.railPinned');
  const [panePinned, togglePane] = usePinned('lt.panePinned');
  const [activeModule, setActiveModule] = useState<ModuleId>('intro');
  const [dataDialogOpen, setDataDialogOpen] = useState(false);

  const [limits, setLimits] = useState<Limits | null>(null);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [meta, setMeta] = useState<GraphMeta | null>(null);
  const [graph, setGraph] = useState<GraphData>(EMPTY);
  const [display, setDisplay] = useState<GraphDisplayConfig>(defaultDisplayConfig);
  const [serverMinDegree, setServerMinDegree] = useState(1);
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const [fileProblems, setFileProblems] = useState<{ filename: string; error: string | null }[]>([]);

  const t = useMemo(() => getTranslation(language), [language]);

  // Das Theme hängt an :root, wie im Handoff vorgesehen.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('lt.theme', theme); } catch { /* privates Fenster */ }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
    try { localStorage.setItem('lt.language', language); } catch { /* privates Fenster */ }
  }, [language]);

  useEffect(() => {
    try { localStorage.setItem('lt.layout', layout); } catch { /* privates Fenster */ }
  }, [layout]);

  useEffect(() => { api.config().then(setLimits).catch(() => setLimits(null)); }, []);

  const filtered = useMemo<GraphData>(() => {
    const { minDegree, activeRelations } = display;
    const edges = graph.edges.filter((e) => activeRelations.has(e.type));
    const degree = new Map<string, number>();
    for (const e of edges) {
      const s = endpointId(e.source);
      const tg = endpointId(e.target);
      degree.set(s, (degree.get(s) ?? 0) + 1);
      degree.set(tg, (degree.get(tg) ?? 0) + 1);
    }
    const keep = new Set([...degree].filter(([, d]) => d >= Math.max(minDegree, 1)).map(([id]) => id));
    return {
      nodes: graph.nodes.filter((n) => keep.has(n.id)).map((n) => ({ ...n, degree: degree.get(n.id) ?? 0 })),
      edges: edges.filter((e) => keep.has(endpointId(e.source)) && keep.has(endpointId(e.target))),
    };
  }, [graph, display]);

  const fetchGraph = useCallback(async (id: string) => {
    // Von unten nach oben probieren: Der kleinste Mindestgrad zeigt am
    // meisten, aber der Server verweigert zu große Antworten.
    let lastError: unknown;
    for (const minDegree of DEGREE_LADDER) {
      try {
        const payload = await api.graph(id, { minDegree });
        setGraph(fromApi(payload.nodes, payload.edges));
        setServerMinDegree(minDegree);
        setDisplay((prev) => ({ ...prev, minDegree }));
        return;
      } catch (e) {
        lastError = e;
        if (!(e instanceof ApiError) || e.status !== 413) throw e;
      }
    }
    throw lastError;
  }, []);

  const applyDataset = useCallback((next: Dataset) => {
    setDataset(next);
    setGraph(EMPTY);
    setMeta(null);
    setFileProblems([]);
    setError('');
  }, []);

  const buildGraph = useCallback(async (title?: string) => {
    if (!dataset) { setError(t.chooseDataFirst); return; }
    setBusy(t.building);
    setError('');
    setProgress({ done: 0, total: dataset.file_count });
    try {
      const status = await api.build(dataset.directory, title ?? '', (done, total) => setProgress({ done, total }));
      setMeta(status.meta);
      setFileProblems(status.files);
      await fetchGraph(status.meta!.id);
      setActiveModule('graph');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
      setProgress(null);
    }
  }, [dataset, fetchGraph, t]);

  const loadGraphById = useCallback(async (id: string) => {
    setBusy(t.loading);
    setError('');
    try {
      const [graphMeta] = await Promise.all([api.graphMeta(id)]);
      setMeta(graphMeta);
      setDataset(null);
      setFileProblems([]);
      await fetchGraph(id);
      setActiveModule('graph');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  }, [fetchGraph, t]);

  const reset = useCallback(() => {
    setDataset(null);
    setMeta(null);
    setGraph(EMPTY);
    setDisplay(defaultDisplayConfig);
    setServerMinDegree(1);
    setFileProblems([]);
    setError('');
    setActiveModule('intro');
  }, []);

  const value: WorkbenchValue = {
    language, setLanguage: setLanguageState, t,
    theme, toggleTheme: () => setTheme((v) => (v === 'light' ? 'dark' : 'light')),
    layout, setLayout: setLayoutState,
    railPinned, toggleRail, panePinned, togglePane,
    activeModule, setActiveModule,
    dataDialogOpen, setDataDialogOpen,

    limits, dataset, meta, graph, filtered, display, serverMinDegree,
    busy, progress, error, fileProblems,
    applyDataset, buildGraph, loadGraphById, reset, setError,

    toggleRelation: (type) => setDisplay((prev) => {
      const next = new Set(prev.activeRelations);
      if (next.has(type)) next.delete(type); else next.add(type);
      return { ...prev, activeRelations: next };
    }),
    setMinDegree: (minDegree) => setDisplay((prev) => ({ ...prev, minDegree })),
    setShowLabels: (showLabels) => setDisplay((prev) => ({ ...prev, showLabels })),
    setShowEdgeLabels: (showEdgeLabels) => setDisplay((prev) => ({ ...prev, showEdgeLabels })),
    setGraphTheme: (theme) => setDisplay((prev) => ({ ...prev, theme })),
    setGraphLayout: (layout) => setDisplay((prev) => ({ ...prev, layout })),
  };

  return <WorkbenchContext.Provider value={value}>{children}</WorkbenchContext.Provider>;
}
