// Ergebnis-Panel (Handoff §4): Werkzeugleiste, Kennzahlen-Strip, Zeichenfläche.
//
// Wo im Handoff eine Treffertabelle steht, steht hier der Graph — die
// Kennzahlen darüber sind dieselbe Idee: anklickbare Balken, die den
// Anzeigefilter setzen.

import { useRef, useState } from 'react';
import { api } from '../api/client';
import { formatNumber } from '../config/i18n';
import {
  Callout, Dialog, Field, GhostButton, IconButton, MonoBadge, PrimaryButton,
  Select, TextInput, inputStyle,
} from '../design/ui';
import { Sparkbars } from '../design/widgets';
import { GraphCanvas, type GraphCanvasHandle } from '../graph/GraphCanvas';
import { RELATION_TYPES, type RelationType } from '../graph/types';
import { useWorkbench } from '../state/workbench';

const PNG_PRESETS = [
  { value: '1920x1080', label: '1920 × 1080 (Full HD)' },
  { value: '2560x1440', label: '2560 × 1440 (2K)' },
  { value: '3840x2160', label: '3840 × 2160 (4K)' },
  { value: '2480x3508', label: '2480 × 3508 (A4, 300 dpi)' },
  { value: '3508x4961', label: '3508 × 4961 (A3, 300 dpi)' },
];

const RELATION_LABEL: Record<RelationType, 'relationCompound' | 'relationDerivative' | 'relationFamily' | 'relationEtymology'> = {
  compound: 'relationCompound',
  derivative: 'relationDerivative',
  family: 'relationFamily',
  etymology: 'relationEtymology',
};

function Stat({ label, value, sub, children }: {
  label: string; value: string; sub?: string; children?: React.ReactNode;
}) {
  return (
    <div style={{
      padding: '8px 14px', borderRight: '1px solid var(--lt-line-1)',
      display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0,
    }}>
      <span className="lt-eyebrow">{label}</span>
      <span style={{ fontSize: 14, fontWeight: 600 }}>{value}</span>
      {sub && (
        <span style={{ fontFamily: 'var(--lt-font-mono)', fontSize: 10.5, color: 'var(--lt-fg-3)' }}>
          {sub}
        </span>
      )}
      {children}
    </div>
  );
}

export function ResultsPane() {
  const {
    t, language, meta, graph, filtered, display, setMinDegree, toggleRelation,
  } = useWorkbench();
  const canvasRef = useRef<GraphCanvasHandle>(null);
  const [pngOpen, setPngOpen] = useState(false);
  const [preset, setPreset] = useState(PNG_PRESETS[0].value);
  const [publishOpen, setPublishOpen] = useState(false);
  const [search, setSearch] = useState('');

  const n = (value: number) => formatNumber(value, language);

  if (!meta) {
    return (
      <section style={{
        gridArea: 'main', display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--lt-fg-3)', fontSize: 13,
      }}>
        {t.noDataYet}
      </section>
    );
  }

  const byType = RELATION_TYPES.map((type) => ({
    name: t[RELATION_LABEL[type]],
    count: filtered.edges.filter((e) => e.type === type).length,
  }));

  // Gradverteilung: wie viele Knoten haben Grad 1, 2, 3 … Ein Klick setzt den
  // Mindestgrad — dieselbe Geste wie im Handoff, wo ein Balken die Tabelle
  // filtert.
  const degrees = [1, 2, 3, 4, 5, 6].map((degree) => ({
    name: `≥ ${degree}`,
    count: graph.nodes.filter((node) => node.degree >= degree).length,
  }));

  const unresolved = graph.nodes.filter((node) => !node.resolved).length;
  const matches = search.trim()
    ? filtered.nodes.filter((node) => node.label.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 8)
    : [];

  const exportPng = () => {
    const [w, h] = preset.split('x').map(Number);
    canvasRef.current?.exportPNG(w, h, `${meta.id}_${w}x${h}.png`);
    setPngOpen(false);
  };

  return (
    <section style={{
      gridArea: 'main', display: 'flex', flexDirection: 'column',
      minHeight: 0, minWidth: 0, background: 'var(--lt-bg-0)',
    }}>
      {/* Werkzeugleiste */}
      <div style={{
        height: 44, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10,
        padding: '0 12px', borderBottom: '1px solid var(--lt-line-1)',
      }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{meta.title || t.appTitle}</span>
        <MonoBadge>
          {n(filtered.nodes.length)} {t.nodes} · {n(filtered.edges.length)} {t.edges}
          {meta.duration_ms > 0 && ` · ${(meta.duration_ms / 1000).toFixed(2)} s`}
        </MonoBadge>

        <div style={{ flex: 1 }} />

        <div style={{ position: 'relative' }}>
          <input
            value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchNode}
            style={{ ...inputStyle, width: 200, height: 26 }}
          />
          {matches.length > 0 && (
            <div style={{
              position: 'absolute', top: 30, left: 0, right: 0, zIndex: 30,
              background: 'var(--lt-bg-0)', border: '1px solid var(--lt-line-2)',
              borderRadius: 'var(--lt-r-sm)', boxShadow: 'var(--lt-shadow-pop)', overflow: 'hidden',
            }}>
              {matches.map((node) => (
                <button
                  key={node.id} type="button"
                  onClick={() => { canvasRef.current?.focusNode(node.id); setSearch(''); }}
                  style={{
                    display: 'block', width: '100%', textAlign: 'left', padding: '6px 9px',
                    background: 'transparent', border: 0, cursor: 'pointer',
                    fontSize: 12.5, color: 'var(--lt-fg-1)',
                  }}
                >
                  {node.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <IconButton name="refresh" title={t.resetView} onClick={() => canvasRef.current?.resetView()} />
        <IconButton name="grid" title={t.centerGraph} onClick={() => canvasRef.current?.centerGraph()} />
      </div>

      {/* Kennzahlen */}
      <div style={{
        flexShrink: 0, display: 'grid', gridTemplateColumns: '1.4fr 1.4fr 1fr 1fr',
        borderBottom: '1px solid var(--lt-line-1)', background: 'var(--lt-bg-0)',
      }}>
        <Stat label={t.relations} value={`${n(filtered.edges.length)} ${t.edges}`}
              sub={byType.filter((b) => b.count > 0).map((b) => `${b.name} ${n(b.count)}`).join(' · ') || '—'}>
          <Sparkbars
            data={byType} interactive color="var(--lt-primary)" width={130} height={22}
            onSelect={(i) => toggleRelation(RELATION_TYPES[i])}
          />
        </Stat>

        <Stat label={t.minDegree} value={`${n(filtered.nodes.length)} ${t.nodes}`}
              sub={`${t.minDegree} ≥ ${display.minDegree}`}>
          <Sparkbars
            data={degrees} interactive color="var(--lt-info)" width={130} height={22}
            activeIndex={display.minDegree - 1}
            onSelect={(i) => setMinDegree(i + 1)}
          />
        </Stat>

        <Stat
          label={t.resolved}
          value={`${n(meta.resolved_node_count)}`}
          sub={unresolved > 0 ? `${n(unresolved)} ${t.unresolved}` : '—'}
        />

        <Stat
          label={meta.file_count > 0 ? t.files : t.source}
          value={meta.file_count > 0 ? n(meta.file_count) : t[`sourceKind${meta.source_kind[0].toUpperCase()}${meta.source_kind.slice(1)}` as 'sourceKindUpload']}
          sub={meta.entry_count > 0 ? `${n(meta.entry_count)} ${t.articles}` : undefined}
        />
      </div>

      {/* Zeichenfläche */}
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {filtered.nodes.length === 0
          ? (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
              justifyContent: 'center', padding: 24,
            }}>
              <Callout tone="warn" icon="warn">{t.buildEmpty}</Callout>
            </div>
          )
          : <GraphCanvas ref={canvasRef} data={filtered} config={display} />}
      </div>

      {/* Fußzeile */}
      <div style={{
        height: 48, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8,
        padding: '0 12px', borderTop: '1px solid var(--lt-line-1)',
      }}>
        <span className="lt-eyebrow">{t.export}</span>
        <GhostButton icon="download" onClick={() => canvasRef.current?.exportSVG(`${meta.id}.svg`)}>
          {t.exportSVG}
        </GhostButton>
        <GhostButton icon="download" onClick={() => setPngOpen(true)}>{t.exportPNG}</GhostButton>
        <a href={api.exportUrl(meta.id, 'json')} download style={{ textDecoration: 'none' }}>
          <GhostButton icon="download">{t.exportJSON}</GhostButton>
        </a>
        <a href={api.exportUrl(meta.id, 'csv')} download style={{ textDecoration: 'none' }}>
          <GhostButton icon="download">{t.exportCSV}</GhostButton>
        </a>
        <div style={{ flex: 1 }} />
        {!meta.published && (
          <GhostButton icon="check" onClick={() => setPublishOpen(true)}>{t.saveToCatalogue}</GhostButton>
        )}
      </div>

      {pngOpen && (
        <Dialog title={t.exportPNG} icon="download" width={420} onClose={() => setPngOpen(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Field label={t.resolution}>
              <Select value={preset} onChange={setPreset} options={PNG_PRESETS} />
            </Field>
            <PrimaryButton icon="download" full onClick={exportPng}>{t.exportPNG}</PrimaryButton>
          </div>
        </Dialog>
      )}

      {publishOpen && <PublishDialog onClose={() => setPublishOpen(false)} />}
    </section>
  );
}

function PublishDialog({ onClose }: { onClose: () => void }) {
  const { t, meta } = useWorkbench();
  const [title, setTitle] = useState(meta?.title ?? '');
  const [labelEn, setLabelEn] = useState(meta?.label_en ?? '');
  const [token, setToken] = useState('');
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(false);

  const save = async () => {
    if (!meta) return;
    setProblem('');
    try {
      await api.publish(meta.id, title, labelEn || null, token);
      setDone(true);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Dialog title={t.saveToCatalogue} icon="check" width={480} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Field label={t.saveTitle}><TextInput value={title} onChange={setTitle} /></Field>
        <Field label={t.saveTitleEn}><TextInput value={labelEn} onChange={setLabelEn} /></Field>
        <Field label={t.adminToken} hint={t.adminTokenHint}>
          <TextInput value={token} onChange={setToken} type="password" />
        </Field>
        {problem && <Callout tone="err" icon="warn">{problem}</Callout>}
        {done
          ? <Callout tone="primary" icon="check">{t.saved}</Callout>
          : (
            <PrimaryButton icon="check" full disabled={!title.trim() || !token} onClick={save}>
              {t.save}
            </PrimaryButton>
          )}
      </div>
    </Dialog>
  );
}
