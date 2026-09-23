// Spiegel der API-Formen aus pdl_lt_dictgraph/core/models.py und api/schemas.py.
//
// Bewusst OHNE d3-Import: Wer die API-Typen benutzt, soll nicht @types/d3
// mitziehen müssen. Die Simulationsfelder (x, y, fx, fy) hängen in
// graph/types.ts an einer abgeleiteten Form.

export const RELATION_TYPES = ['compound', 'derivative', 'family', 'etymology'] as const;
export type RelationType = (typeof RELATION_TYPES)[number];

export type NodeRole = 'source' | 'target' | 'bidirectional';
export type SourceKind = 'upload' | 'database' | 'imported' | 'seed';

export interface ApiNode {
  id: string;
  label: string;
  role: NodeRole;
  degree: number;
  /** Ob im verarbeiteten Bestand ein eigener <entry> lag. Über einen
   *  Buchstaben-Ausschnitt ist das die Ausnahme, über ein ganzes Wörterbuch
   *  die Regel (~96 % in bwb). */
  resolved: boolean;
}

export interface ApiEdge {
  source: string;
  target: string;
  type: RelationType;
}

export interface ApiGraph {
  nodes: ApiNode[];
  edges: ApiEdge[];
}

export interface GraphMeta {
  id: string;
  title: string;
  source_kind: SourceKind;
  node_count: number;
  edge_count: number;
  edge_counts_by_type: Record<string, number>;
  resolved_node_count: number;
  duplicate_ids: number;
  file_count: number;
  entry_count: number;
  duration_ms: number;
  created_at: string;
  published: boolean;
  label_en: string | null;
  truncated: boolean;
  notes: string[];
}

export interface FileReport {
  filename: string;
  entry_count: number;
  node_count: number;
  edge_count: number;
  error: string | null;
}

export interface Dataset {
  directory: string;
  session_id: string;
  file_count: number;
  files: { subdir: string; filename: string; size_kb: number }[];
  errors: string[];
}

export interface JobHandle {
  job_id: string;
  total: number;
}

export interface BuildStatus {
  status: 'running' | 'ok' | 'error';
  done: number;
  total: number;
  phase: string;
  error: string | null;
  meta: GraphMeta | null;
  files: FileReport[];
}

export interface DbLoadStatus {
  status: 'running' | 'ok' | 'error';
  done: number;
  total: number;
  error: string | null;
  result: Dataset | null;
}

export interface Limits {
  max_file_mb: number;
  max_zip_mb: number;
  max_upload_files: number;
  max_nodes: number;
  max_edges: number;
  max_response_nodes: number;
  max_db_articles: number;
  strict_limits: boolean;
}

export interface LetterSummary {
  letter: string;
  article_count: number;
  tl0_count: number;
  relation_article_count: number;
  relation_count: number;
}

export interface ResourceSummary extends Omit<LetterSummary, 'letter'> {
  resource_id: string;
  label: string;
  letters: LetterSummary[];
}

export interface ArticleSummary {
  source_path: string;
  article_id: string;
  lemma: string | null;
  pos: string | null;
  has_tl0: boolean;
  relation_count: number;
}

export interface SearchHit extends ArticleSummary {
  resource_id: string;
  letter: string;
}

export interface IndexStatus {
  configured: boolean;
  /** Live geprüft; null = nicht geprüft (kein Zugang eingerichtet). */
  reachable: boolean | null;
  tl0_available: boolean | null;
  db_error: string | null;
  built: boolean;
  build_id: number | null;
  finished_at: string | null;
  article_count: number;
  tl0_count: number;
  relation_article_count: number;
  error: string | null;
}

export interface DbSelection {
  resource_ids: string[];
  resource_letters: [string, string][];
  articles: [string, string][];
}
