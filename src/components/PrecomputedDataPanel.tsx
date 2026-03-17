// Precomputed Data Panel - Load existing JSON or CSV graph files

import { useRef, useState, useEffect } from 'react';
import {
  Paper,
  Box,
  Title,
  Text,
  Group,
  Stack,
  Button,
  Badge,
  Alert,
  Divider,
  Code,
  Select,
} from '@mantine/core';
import { GraphData, GraphNode, GraphEdge } from '../types/graph';
import { UILanguage, getTranslation } from '../config/i18n';

interface ExampleEntry {
  id: string;
  labelDe: string;
  labelEn: string;
  file: string;
}

interface PrecomputedDataPanelProps {
  uiLanguage: UILanguage;
  onDataLoaded: (data: GraphData) => void;
  onShowGraph: () => void;
}

// Parse JSON format: { nodes: [{id, label}], links: [{source, target, type}] }
function parseJsonData(text: string): GraphData {
  const raw = JSON.parse(text) as {
    nodes: Array<{ id: string; label?: string }>;
    links?: Array<{ source: string; target: string; type?: string }>;
    edges?: Array<{ source: string; target: string; type?: string }>;
  };

  const linksArray = raw.links ?? raw.edges ?? [];

  // Compute degrees and roles
  const outgoing = new Set<string>();
  const incoming = new Set<string>();
  for (const l of linksArray) {
    outgoing.add(l.source);
    incoming.add(l.target);
  }
  const degreeMap = new Map<string, number>();
  for (const l of linksArray) {
    degreeMap.set(l.source, (degreeMap.get(l.source) ?? 0) + 1);
    degreeMap.set(l.target, (degreeMap.get(l.target) ?? 0) + 1);
  }

  const nodeRole = (id: string): GraphNode['role'] => {
    const out = outgoing.has(id);
    const inc = incoming.has(id);
    if (out && inc) return 'bidirectional';
    if (out) return 'source';
    return 'target';
  };

  const nodes: GraphNode[] = raw.nodes.map((n) => ({
    id: n.id,
    label: n.label ?? (n.id.includes('__') ? n.id.split('__').pop()! : n.id),
    role: nodeRole(n.id),
    degree: degreeMap.get(n.id) ?? 0,
  }));

  const edges: GraphEdge[] = linksArray.map((l) => ({
    source: l.source,
    target: l.target,
    type: (l.type ?? 'compound') as GraphEdge['type'],
  }));

  return { nodes, edges };
}

// Parse CSV format: source_node,target_node,type
function parseCsvData(text: string): GraphData {
  const lines = text.trim().split('\n');
  const rawEdges: Array<{ source: string; target: string; type: string }> = [];
  const nodeSet = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || (i === 0 && line.toLowerCase().startsWith('source'))) continue;
    const parts = line.split(',');
    if (parts.length < 2) continue;
    const source = parts[0].trim();
    const target = parts[1].trim();
    const type = parts[2]?.trim() ?? 'compound';
    rawEdges.push({ source, target, type });
    nodeSet.add(source);
    nodeSet.add(target);
  }

  const outgoing = new Set(rawEdges.map((e) => e.source));
  const incoming = new Set(rawEdges.map((e) => e.target));
  const degreeMap = new Map<string, number>();
  for (const e of rawEdges) {
    degreeMap.set(e.source, (degreeMap.get(e.source) ?? 0) + 1);
    degreeMap.set(e.target, (degreeMap.get(e.target) ?? 0) + 1);
  }

  const nodeRole = (id: string): GraphNode['role'] => {
    const out = outgoing.has(id);
    const inc = incoming.has(id);
    if (out && inc) return 'bidirectional';
    if (out) return 'source';
    return 'target';
  };

  const nodes: GraphNode[] = Array.from(nodeSet).map((id) => ({
    id,
    label: id.includes('__') ? id.split('__').pop()! : id,
    role: nodeRole(id),
    degree: degreeMap.get(id) ?? 0,
  }));

  const edges: GraphEdge[] = rawEdges.map((e) => ({
    source: e.source,
    target: e.target,
    type: e.type as GraphEdge['type'],
  }));

  return { nodes, edges };
}

export const PrecomputedDataPanel = ({
  uiLanguage,
  onDataLoaded,
  onShowGraph,
}: PrecomputedDataPanelProps) => {
  const t = getTranslation(uiLanguage);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const [loadedFile, setLoadedFile] = useState<string | null>(null);
  const [stats, setStats] = useState<{ nodes: number; edges: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Example data
  const [examples, setExamples] = useState<ExampleEntry[]>([]);
  const [selectedExample, setSelectedExample] = useState<string | null>(null);
  const [exampleLoading, setExampleLoading] = useState(false);

  useEffect(() => {
    fetch('examples.json')
      .then((r) => r.json())
      .then((data: ExampleEntry[]) => setExamples(data))
      .catch(() => {/* silently ignore if not found */});
  }, []);

  const handleLoadExample = async () => {
    if (!selectedExample) return;
    const entry = examples.find((e) => e.id === selectedExample);
    if (!entry) return;
    setExampleLoading(true);
    setError(null);
    setLoadedFile(null);
    setStats(null);
    try {
      const res = await fetch(entry.file);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const data = parseJsonData(text);
      const label = uiLanguage === 'de' ? entry.labelDe : entry.labelEn;
      setLoadedFile(label);
      setStats({ nodes: data.nodes.length, edges: data.edges.length });
      onDataLoaded(data);
    } catch (err) {
      setError(String(err));
    } finally {
      setExampleLoading(false);
    }
  };

  const handleLoad = async (file: File, format: 'json' | 'csv') => {
    setError(null);
    setLoadedFile(null);
    setStats(null);

    try {
      const text = await file.text();
      const data = format === 'json' ? parseJsonData(text) : parseCsvData(text);
      setLoadedFile(file.name);
      setStats({ nodes: data.nodes.length, edges: data.edges.length });
      onDataLoaded(data);
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <Paper
      shadow="sm"
      radius="md"
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        border: '1px solid #b7c8c1',
        overflow: 'hidden',
      }}
    >
      <Box
        p="sm"
        style={{
          borderBottom: '1px solid #b7c8c1',
          backgroundColor: '#f8faf9',
          borderRadius: 'var(--mantine-radius-md) var(--mantine-radius-md) 0 0',
          flexShrink: 0,
        }}
      >
        <Title order={4} style={{ color: '#003835' }}>
          {t.precomputedTitle}
        </Title>
      </Box>

      <Box p="md" style={{ flex: 1, overflowY: 'auto' }}>
        <Stack gap="md">

          {/* ── 1. Eigene Daten ── */}
          <Stack gap="xs">
            <Text size="sm" fw={500}>{t.precomputedOwnDataLabel}</Text>
            <Text size="xs" c="dimmed">{t.precomputedDesc}</Text>

            <Stack gap="xs">
              <Text size="xs" fw={500} c="dimmed">JSON:</Text>
              <Code block fz="xs">
                {`{ "nodes": [{"id": "bwb__Word", "label": "Word"}],\n  "links": [{"source": "bwb__A", "target": "bwb__B", "type": "compound"}] }`}
              </Code>
              <Text size="xs" fw={500} c="dimmed">CSV:</Text>
              <Code block fz="xs">
                source_node,target_node,type{'\n'}
                bwb__A,bwb__B,compound
              </Code>
            </Stack>

            <input
              ref={jsonInputRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleLoad(f, 'json');
                e.target.value = '';
              }}
            />
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleLoad(f, 'csv');
                e.target.value = '';
              }}
            />

            <Group gap="sm">
              <Button
                variant="outline"
                color="evergreen"
                size="sm"
                onClick={() => jsonInputRef.current?.click()}
              >
                {t.precomputedLoadJSON}
              </Button>
              <Button
                variant="outline"
                color="evergreen"
                size="sm"
                onClick={() => csvInputRef.current?.click()}
              >
                {t.precomputedLoadCSV}
              </Button>
            </Group>
          </Stack>

          {/* ── 2. Beispieldaten ── */}
          {examples.length > 0 && (
            <>
              <Divider />
              <Stack gap="xs">
                <Text size="sm" fw={500}>{t.precomputedExamplesLabel}</Text>
                <Group gap="sm" align="flex-end">
                  <Select
                    placeholder={t.precomputedExamplesPlaceholder}
                    data={examples.map((e) => ({
                      value: e.id,
                      label: uiLanguage === 'de' ? e.labelDe : e.labelEn,
                    }))}
                    value={selectedExample}
                    onChange={setSelectedExample}
                    size="sm"
                    style={{ flex: 1 }}
                  />
                  <Button
                    color="evergreen"
                    size="sm"
                    disabled={!selectedExample}
                    loading={exampleLoading}
                    onClick={handleLoadExample}
                  >
                    {t.precomputedExamplesLoad}
                  </Button>
                </Group>
              </Stack>
            </>
          )}

          {/* ── 3. Ergebnis ── */}
          {(error || (loadedFile && stats)) && (
            <>
              <Divider />
              <Stack gap="xs">
                <Text size="sm" fw={500}>{t.precomputedResultLabel}</Text>

                {error && (
                  <Alert color="red" variant="light" radius="sm">
                    {error}
                  </Alert>
                )}

                {loadedFile && stats && (
                  <>
                    <Text size="sm" c="dimmed">{loadedFile}</Text>
                    <Group gap="xs">
                      <Badge color="evergreen" variant="filled">
                        {stats.nodes} {t.precomputedNodes}
                      </Badge>
                      <Badge color="blue" variant="filled">
                        {stats.edges} {t.precomputedEdges}
                      </Badge>
                    </Group>
                    <Button
                      variant="filled"
                      color="evergreen"
                      size="sm"
                      onClick={onShowGraph}
                      disabled={stats.edges === 0}
                    >
                      {t.precomputedShowGraph}
                    </Button>
                  </>
                )}
              </Stack>
            </>
          )}

        </Stack>
      </Box>
    </Paper>
  );
};
