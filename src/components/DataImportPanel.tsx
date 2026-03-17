// Data Import Panel - XML file upload with relation type selection

import { useState, useRef } from 'react';
import {
  Paper,
  Box,
  Title,
  Text,
  Group,
  Stack,
  Button,
  Checkbox,
  Badge,
  Table,
  Alert,
  Divider,
} from '@mantine/core';
import { GraphData, RelationConfig, defaultRelationConfig, ParsedFileInfo, ImportResult } from '../types/graph';
import { UILanguage, getTranslation } from '../config/i18n';
import { useXmlParser } from '../hooks/useXmlParser';
import { useAppSettings } from '../hooks/useAppSettings';

interface DataImportPanelProps {
  uiLanguage: UILanguage;
  graphData: GraphData | null;
  onDataLoaded: (data: GraphData) => void;
  onShowGraph: () => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Simple {key} template interpolation for i18n strings */
function fmt(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

// ── Download helpers ──────────────────────────────────────────────────────────

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadGraphJson(data: GraphData, filename: string) {
  const payload = {
    nodes: data.nodes.map((n) => ({ id: n.id, label: n.label })),
    links: data.edges.map((e) => ({
      source: typeof e.source === 'string' ? e.source : (e.source as { id: string }).id,
      target: typeof e.target === 'string' ? e.target : (e.target as { id: string }).id,
      type: e.type,
    })),
  };
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    filename
  );
}

function downloadGraphCsv(data: GraphData, filename: string) {
  const rows = data.edges.map((e) => {
    const s = typeof e.source === 'string' ? e.source : (e.source as { id: string }).id;
    const t = typeof e.target === 'string' ? e.target : (e.target as { id: string }).id;
    return `${s},${t},${e.type}`;
  });
  triggerDownload(
    new Blob([['source_node,target_node,type', ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8',
    }),
    filename
  );
}

const UploadIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17,8 12,3 7,8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

export const DataImportPanel = ({ uiLanguage, graphData, onDataLoaded, onShowGraph }: DataImportPanelProps) => {
  const t = getTranslation(uiLanguage);
  const { parseFiles, isProcessing } = useXmlParser();
  const settings = useAppSettings();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [relationConfig, setRelationConfig] = useState<RelationConfig>(defaultRelationConfig);
  const [fileInfos, setFileInfos] = useState<ParsedFileInfo[]>([]);
  const [resultStats, setResultStats] = useState<{ nodes: number; edges: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [pendingResult, setPendingResult] = useState<ImportResult | null>(null);
  const [tablePage, setTablePage] = useState(0);

  const TABLE_PAGE_SIZE = 10;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    setSelectedFiles(files);
    setFileInfos([]);
    setResultStats(null);
    setError(null);
  };

  const applyResult = (result: ImportResult) => {
    setFileInfos(result.fileInfos);
    setResultStats({ nodes: result.totalNodes, edges: result.totalEdges });
    setTablePage(0);
    onDataLoaded(result.data);
    setPendingResult(null);
    setWarning(null);
  };

  const handleProcess = async () => {
    if (selectedFiles.length === 0) return;

    const activeCount = Object.values(relationConfig).filter(Boolean).length;
    if (activeCount === 0) {
      setError(t.importNoRelationsSelected);
      return;
    }
    setError(null);
    setWarning(null);
    setPendingResult(null);

    // File size check
    const maxBytes = settings.maxFileSizeMB * 1024 * 1024;
    const oversized = selectedFiles.filter((f) => f.size > maxBytes);
    if (oversized.length > 0) {
      const msg = fmt(
        settings.strictLimits ? t.importErrFileTooLarge : t.importWarnFileTooLarge,
        { count: oversized.length, limit: settings.maxFileSizeMB }
      );
      if (settings.strictLimits) {
        setError(msg);
        return;
      }
      setWarning(msg);
    }

    try {
      const result = await parseFiles(selectedFiles, relationConfig);

      // Edge count check
      if (result.totalEdges > settings.maxTotalEdges) {
        const msg = fmt(
          settings.strictLimits ? t.importErrGraphTooLarge : t.importWarnGraphTooLarge,
          {
            edges: result.totalEdges.toLocaleString(),
            limit: settings.maxTotalEdges.toLocaleString(),
          }
        );
        if (settings.strictLimits) {
          setError(msg);
          return;
        }
        // Soft mode: show preview, wait for user confirmation
        setFileInfos(result.fileInfos);
        setResultStats({ nodes: result.totalNodes, edges: result.totalEdges });
        setTablePage(0);
        setPendingResult(result);
        setWarning(msg);
        return;
      }

      applyResult(result);
    } catch (err) {
      setError(String(err));
    }
  };

  const toggleRelation = (key: keyof RelationConfig) => {
    setRelationConfig((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const relationItems: { key: keyof RelationConfig; label: string; color: string }[] = [
    { key: 'compound', label: t.importRelationCompound, color: '#3ba55d' },
    { key: 'derivative', label: t.importRelationDerivative, color: '#ed4245' },
    { key: 'family', label: t.importRelationFamily, color: '#faa61a' },
    { key: 'etymology', label: t.importRelationEtymology, color: '#5865f2' },
  ];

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
      {/* Header */}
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
          {t.importTitle}
        </Title>
      </Box>

      {/* Content */}
      <Box p="md" style={{ flex: 1, overflowY: 'auto' }}>
        <Stack gap="md">
          {/* File Upload */}
          <Stack gap="xs">
            <Text size="sm" fw={500} c="dimmed">
              {t.importUploadLabel}
            </Text>
            <Text size="xs" c="dimmed">
              {t.importUploadDesc}
            </Text>

            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".xml"
              multiple
              style={{ display: 'none' }}
              onChange={handleFileSelect}
            />

            <Button
              variant="outline"
              color="evergreen"
              leftSection={<UploadIcon />}
              onClick={() => fileInputRef.current?.click()}
              size="sm"
            >
              {t.importDropHint}
            </Button>

            {selectedFiles.length > 0 ? (
              <Text size="xs" c="dimmed">
                <Text span fw={500} c="evergreen">{selectedFiles.length}</Text>{' '}
                {t.importFilesSelected}
              </Text>
            ) : (
              <Text size="xs" c="dimmed">
                {t.importNoFiles}
              </Text>
            )}
          </Stack>

          <Divider />

          {/* Relation type selection */}
          <Stack gap="xs">
            <Text size="sm" fw={500}>
              {t.importRelationsLabel}
            </Text>
            {relationItems.map(({ key, label, color }) => (
              <Group key={key} gap="xs" align="center">
                <Checkbox
                  checked={relationConfig[key]}
                  onChange={() => toggleRelation(key)}
                  size="sm"
                />
                <Box
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 2,
                    backgroundColor: color,
                    flexShrink: 0,
                  }}
                />
                <Text size="sm">{label}</Text>
              </Group>
            ))}
          </Stack>

          <Divider />

          {/* Process button */}
          <Button
            color="evergreen"
            onClick={handleProcess}
            loading={isProcessing}
            disabled={selectedFiles.length === 0}
            size="sm"
          >
            {isProcessing ? t.importProcessing : t.importProcessBtn}
          </Button>

          {/* Error */}
          {error && (
            <Alert color="red" variant="light" radius="sm">
              {error}
            </Alert>
          )}

          {/* Warning (soft limits, no confirmation needed) */}
          {warning && !pendingResult && (
            <Alert color="orange" variant="light" radius="sm">
              {warning}
            </Alert>
          )}

          {/* Warning + confirm (soft limits, graph too large) */}
          {pendingResult && warning && (
            <Alert color="orange" variant="light" radius="sm">
              <Stack gap="xs">
                <Text size="sm">{warning}</Text>
                <Group gap="sm">
                  <Button size="xs" color="orange" onClick={() => applyResult(pendingResult)}>
                    {t.importProceedAnyway}
                  </Button>
                  <Button
                    size="xs"
                    variant="subtle"
                    color="gray"
                    onClick={() => { setPendingResult(null); setWarning(null); }}
                  >
                    {t.importDiscard}
                  </Button>
                </Group>
              </Stack>
            </Alert>
          )}

          {/* Results */}
          {fileInfos.length > 0 && (
            <Stack gap="xs">
              <Text size="sm" fw={500}>
                {t.importResults}
              </Text>

              {resultStats && (
                <Group gap="xs">
                  <Badge color="evergreen" variant="filled">
                    {resultStats.nodes} {t.importNodes}
                  </Badge>
                  <Badge color="blue" variant="filled">
                    {resultStats.edges} {t.importEdges}
                  </Badge>
                </Group>
              )}

              <Table striped highlightOnHover withTableBorder withColumnBorders fz="xs">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t.importFilename}</Table.Th>
                    <Table.Th>{t.importNodes}</Table.Th>
                    <Table.Th>{t.importEdges}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {fileInfos.slice(tablePage * TABLE_PAGE_SIZE, (tablePage + 1) * TABLE_PAGE_SIZE).map((info, i) => (
                    <Table.Tr key={i} style={info.error ? { color: 'var(--mantine-color-red-6)' } : {}}>
                      <Table.Td style={{ maxWidth: 200, wordBreak: 'break-all' }}>
                        {info.filename}
                        {info.error && (
                          <Text size="xs" c="red">
                            {info.error}
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td>{info.error ? '—' : info.nodeCount}</Table.Td>
                      <Table.Td>{info.error ? '—' : info.edgeCount}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>

              {fileInfos.length > TABLE_PAGE_SIZE && (
                <Group justify="space-between" align="center">
                  <Button
                    variant="subtle"
                    color="evergreen"
                    size="xs"
                    disabled={tablePage === 0}
                    onClick={() => setTablePage((p) => p - 1)}
                  >
                    ‹
                  </Button>
                  <Text size="xs" c="dimmed">
                    {tablePage + 1} / {Math.ceil(fileInfos.length / TABLE_PAGE_SIZE)}
                  </Text>
                  <Button
                    variant="subtle"
                    color="evergreen"
                    size="xs"
                    disabled={tablePage >= Math.ceil(fileInfos.length / TABLE_PAGE_SIZE) - 1}
                    onClick={() => setTablePage((p) => p + 1)}
                  >
                    ›
                  </Button>
                </Group>
              )}

              <Group gap="sm">
                <Button
                  variant="filled"
                  color="evergreen"
                  size="sm"
                  onClick={onShowGraph}
                  disabled={resultStats?.edges === 0 || !!pendingResult}
                >
                  {t.importShowGraph}
                </Button>
                <Button
                  variant="outline"
                  color="evergreen"
                  size="sm"
                  disabled={!graphData || graphData.edges.length === 0 || !!pendingResult}
                  onClick={() => graphData && downloadGraphJson(graphData, 'wbgraph_export.json')}
                >
                  {t.exportDataJSON}
                </Button>
                <Button
                  variant="outline"
                  color="evergreen"
                  size="sm"
                  disabled={!graphData || graphData.edges.length === 0 || !!pendingResult}
                  onClick={() => graphData && downloadGraphCsv(graphData, 'wbgraph_export.csv')}
                >
                  {t.exportDataCSV}
                </Button>
              </Group>
            </Stack>
          )}
        </Stack>
      </Box>
    </Paper>
  );
};
