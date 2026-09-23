// Zugriff auf /api. Eine Stelle für Fehlerbehandlung und Auftrags-Abfrage.

import type {
  ApiGraph, ArticleSummary, BuildStatus, Dataset, DbLoadStatus, DbSelection,
  GraphMeta, IndexStatus, JobHandle, Limits, RelationType, ResourceSummary, SearchHit,
} from './types';

const BASE = '/api';

/** Fehlermeldungen des Servers sind für Menschen geschrieben („Auswahl
 *  verkleinern", „Mindestgrad erhöhen") — sie gehören unverändert in die
 *  Oberfläche, nicht durch ein generisches „Fehler" ersetzt. */
export class ApiError extends Error {
  // Feld und Zuweisung getrennt statt als Parameter-Property: Letztere ist
  // TypeScript-eigene Syntax, die sich nicht durch blosses Entfernen der Typen
  // übersetzen lässt — `erasableSyntaxOnly` in tsconfig.app.json verbietet sie.
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(BASE + path, init);
  } catch {
    throw new ApiError(0, 'Der Server ist nicht erreichbar.');
  }
  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      if (typeof body?.detail === 'string') detail = body.detail;
      else if (Array.isArray(body?.detail)) detail = body.detail.map((d: { msg: string }) => d.msg).join('; ');
    } catch { /* Antwort ohne JSON-Körper — dann bleibt der Statustext */ }
    throw new ApiError(response.status, detail);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body?: unknown, headers?: Record<string, string>) =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** Einen Vorgang bis zum Ende verfolgen.
 *
 *  500 ms: schnell genug, dass ein kurzer Lauf nicht künstlich hängt, und
 *  langsam genug, dass ein langer Lauf nicht hunderte Anfragen erzeugt. */
async function poll<T extends { status: string }>(
  path: string,
  onProgress?: (done: number, total: number) => void,
  intervalMs = 500,
): Promise<T> {
  for (;;) {
    const status = await get<T & { done: number; total: number }>(path);
    onProgress?.(status.done, status.total);
    if (status.status !== 'running') return status;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

export const api = {
  config: () => get<Limits>('/config'),

  // ── Weg a: Upload ───────────────────────────────────────────────────────
  upload(files: File[], onProgress?: (percent: number) => void): Promise<Dataset> {
    const form = new FormData();
    for (const file of files) {
      // webkitRelativePath trägt beim Ordner-Upload die Unterordner mit —
      // ohne das landeten alle Buchstabenordner flach nebeneinander.
      form.append('files', file, file.webkitRelativePath || file.name);
    }
    // XHR statt fetch: fetch kennt keinen Upload-Fortschritt, und ein
    // Ordner-Upload mit zehntausenden Dateien dauert lange genug, dass eine
    // stumme Oberfläche wie ein Hänger aussieht.
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${BASE}/data/upload`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(JSON.parse(xhr.responseText) as Dataset);
        } else {
          let detail = `${xhr.status} ${xhr.statusText}`;
          try { detail = JSON.parse(xhr.responseText).detail ?? detail; } catch { /* kein JSON */ }
          reject(new ApiError(xhr.status, detail));
        }
      };
      xhr.onerror = () => reject(new ApiError(0, 'Der Upload ist abgebrochen.'));
      xhr.send(form);
    });
  },
  deleteSession: (sessionId: string) =>
    request<void>(`/data/upload/${sessionId}`, { method: 'DELETE' }),

  // ── Weg b: Datenbank ────────────────────────────────────────────────────
  dbStatus: () => get<IndexStatus>('/data/db-index/status'),
  dbTree: () => get<ResourceSummary[]>('/data/db-index/tree'),
  dbLetter: (resourceId: string, letter: string) =>
    get<ArticleSummary[]>(
      `/data/db-index/letter?resource_id=${encodeURIComponent(resourceId)}&letter=${encodeURIComponent(letter)}`),
  dbSearch: (q: string) => get<SearchHit[]>(`/data/db-index/search?q=${encodeURIComponent(q)}`),
  async dbLoad(selection: DbSelection, onProgress?: (done: number, total: number) => void): Promise<Dataset> {
    const handle = await post<JobHandle>('/data/db-load', selection);
    const status = await poll<DbLoadStatus>(`/data/db-load/${handle.job_id}`, onProgress);
    if (status.status === 'error' || !status.result) {
      throw new ApiError(500, status.error ?? 'Das Laden ist fehlgeschlagen.');
    }
    return status.result;
  },

  // ── Stufe 2: bauen ──────────────────────────────────────────────────────
  async build(directory: string, title: string,
              onProgress?: (done: number, total: number) => void): Promise<BuildStatus> {
    const handle = await post<JobHandle>('/graph/build', { directory, title });
    const status = await poll<BuildStatus>(`/graph/build/${handle.job_id}`, onProgress);
    if (status.status === 'error' || !status.meta) {
      throw new ApiError(500, status.error ?? 'Der Graph konnte nicht gebaut werden.');
    }
    return status;
  },

  // ── Wege c und d: Katalog ───────────────────────────────────────────────
  graphs: (publishedOnly = true) => get<GraphMeta[]>(`/graphs?published_only=${publishedOnly}`),
  graphMeta: (id: string) => get<GraphMeta>(`/graphs/${encodeURIComponent(id)}/meta`),
  graph(id: string, options: { minDegree?: number; types?: RelationType[] } = {}) {
    const params = new URLSearchParams();
    if (options.minDegree !== undefined) params.set('min_degree', String(options.minDegree));
    if (options.types) params.set('types', options.types.join(','));
    const query = params.toString();
    return get<ApiGraph>(`/graphs/${encodeURIComponent(id)}${query ? `?${query}` : ''}`);
  },
  importGraph(file: File): Promise<GraphMeta> {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<GraphMeta>('/graphs/import', { method: 'POST', body: form });
  },
  publish: (id: string, title: string, labelEn: string | null, token: string) =>
    post<GraphMeta>(`/graphs/${encodeURIComponent(id)}/publish`,
      { title, label_en: labelEn }, { 'X-Admin-Token': token }),

  /** Export läuft über einen normalen Link, damit der Browser den
   *  Speichern-Dialog zeigt — kein Blob, kein createObjectURL. */
  exportUrl: (id: string, format: 'json' | 'csv') =>
    `${BASE}/graphs/${encodeURIComponent(id)}/export?format=${format}`,
};
