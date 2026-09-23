// Die vier Datenwege an einer Stelle.
//
// Das Designsystem kennt keine Reiter — Moduswechsel läuft über `Segmented`
// (Handoff §3/§4). Upload und Datenbank enden bei einem Verzeichnis, aus dem
// erst der nächste Schritt einen Graphen baut; „Graph laden" und „Katalog"
// liefern den Graphen fertig und springen daran vorbei.

import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { DbSelection, GraphMeta } from '../api/types';
import { formatNumber } from '../config/i18n';
import {
  Callout, Dialog, FilePicker, GhostButton, MonoBadge, PrimaryButton,
} from '../design/ui';
import { HBar, Segmented } from '../design/widgets';
import { useWorkbench } from '../state/workbench';
import { DbTree } from './DbTree';

type Mode = 'upload' | 'database' | 'import' | 'catalogue';

const EMPTY_SELECTION: DbSelection = { resource_ids: [], resource_letters: [], articles: [] };

export function DataDialog() {
  const { t, language, limits, setDataDialogOpen, applyDataset, loadGraphById, setError } = useWorkbench();
  const n = (value: number) => formatNumber(value, language);

  const [mode, setMode] = useState<Mode>('upload');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [info, setInfo] = useState('');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const [selection, setSelection] = useState<DbSelection>(EMPTY_SELECTION);
  const [selectedCount, setSelectedCount] = useState(0);
  const [catalogue, setCatalogue] = useState<GraphMeta[] | null>(null);

  const close = () => setDataDialogOpen(false);

  useEffect(() => {
    if (mode !== 'catalogue' || catalogue !== null) return;
    api.graphs(true).then(setCatalogue).catch(() => setCatalogue([]));
  }, [mode, catalogue]);

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label); setProblem(''); setInfo('');
    try {
      await work();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(''); setProgress(null);
    }
  };

  const doUpload = (files: File[]) => run(t.uploading, async () => {
    const dataset = await api.upload(files);
    applyDataset(dataset);
    const skipped = dataset.errors.length ? ` (${dataset.errors.length} übersprungen)` : '';
    setInfo(`${n(dataset.file_count)} ${t.filesLoaded}${skipped}`);
    if (dataset.errors.length) setProblem(dataset.errors.slice(0, 3).join(' · '));
  });

  const doDbLoad = () => run(t.loading, async () => {
    const dataset = await api.dbLoad(selection, (done, total) => setProgress({ done, total }));
    applyDataset(dataset);
    setInfo(`${n(dataset.file_count)} ${t.filesLoaded}`);
    if (dataset.errors.length) setProblem(dataset.errors.join(' · '));
  });

  const doImport = (files: File[]) => run(t.loading, async () => {
    const meta = await api.importGraph(files[0]);
    close();
    await loadGraphById(meta.id);
  });

  const doCatalogue = (id: string) => run(t.loading, async () => {
    close();
    await loadGraphById(id);
  });

  const modes: { value: Mode; label: string }[] = [
    { value: 'upload', label: t.sourceUpload },
    { value: 'database', label: t.sourceDatabase },
    { value: 'import', label: t.sourceImport },
    { value: 'catalogue', label: t.sourceCatalogue },
  ];

  return (
    <Dialog title={t.dataTitle} icon="folder" onClose={close}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Segmented
          options={modes.map((m) => m.label)}
          value={modes.find((m) => m.value === mode)!.label}
          onChange={(label) => {
            setMode(modes.find((m) => m.label === label)!.value);
            setProblem(''); setInfo('');
          }}
        />

        {mode === 'upload' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--lt-fg-3)' }}>{t.uploadHint}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <FilePicker
                label={busy ? t.uploading : t.chooseFiles} icon="upload" full
                accept=".xml,.zip" multiple disabled={!!busy} onPick={doUpload}
              />
              <FilePicker
                label={busy ? t.uploading : t.chooseFolder} icon="folder" full
                directory disabled={!!busy} onPick={doUpload}
              />
            </div>
            {limits && (
              <div style={{ fontSize: 11, color: 'var(--lt-fg-4)' }}>
                max. {limits.max_file_mb} MB/Datei · ZIP bis {limits.max_zip_mb} MB ·
                {' '}{n(limits.max_upload_files)} {t.files}
              </div>
            )}
          </div>
        )}

        {mode === 'database' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <DbTree onChange={(next, count) => { setSelection(next); setSelectedCount(count); }} />
            <PrimaryButton
              icon="download" full disabled={!!busy || selectedCount === 0} onClick={doDbLoad}
            >
              {progress
                ? `${t.loading} ${n(progress.done)} / ${n(progress.total)}`
                : `${t.load}${selectedCount ? ` (${n(selectedCount)})` : ''}`}
            </PrimaryButton>
            {progress && <HBar value={progress.done} max={progress.total} height={5} />}
          </div>
        )}

        {mode === 'import' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--lt-fg-3)' }}>{t.importHint}</div>
            <FilePicker
              label={busy ? t.loading : t.chooseGraphFile} icon="upload" full
              accept=".json,.csv" disabled={!!busy} onPick={doImport}
            />
          </div>
        )}

        {mode === 'catalogue' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--lt-fg-3)' }}>{t.catalogueHint}</div>
            {catalogue === null && <div style={{ fontSize: 12.5 }}>{t.loading}</div>}
            {catalogue?.length === 0 && <Callout tone="warn" icon="warn">{t.catalogueEmpty}</Callout>}
            {catalogue?.map((graph) => (
              <div
                key={graph.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px',
                  background: 'var(--lt-bg-0)', border: '1px solid var(--lt-line-1)',
                  borderRadius: 'var(--lt-r-sm)',
                }}
              >
                <span style={{ flex: 1, fontSize: 12.5, minWidth: 0 }}>
                  {(language === 'en' && graph.label_en) || graph.title}
                </span>
                <MonoBadge>
                  {n(graph.node_count)} · {n(graph.edge_count)}
                </MonoBadge>
                <GhostButton icon="play" disabled={!!busy} onClick={() => doCatalogue(graph.id)}>
                  {t.load}
                </GhostButton>
              </div>
            ))}
          </div>
        )}

        {problem && <Callout tone="warn" icon="warn">{problem}</Callout>}
        {info && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, fontSize: 12, color: 'var(--lt-primary)' }}>{info}</span>
            <PrimaryButton onClick={() => { close(); setError(''); }}>{t.continue_}</PrimaryButton>
          </div>
        )}
      </div>
    </Dialog>
  );
}
