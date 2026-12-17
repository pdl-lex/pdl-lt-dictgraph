// Konfigurator, 380 px (Handoff §3): Modulkopf, aufklappbare Sektionen,
// Aktionszeile unten. Anheftbar wie die Rail (KONVENTIONEN §13).

import { getTheme, graphThemes } from '../graph/graphThemes';
import { RELATION_TYPES, type GraphThemeName, type LayoutType, type RelationType } from '../graph/types';
import { formatNumber } from '../config/i18n';
import {
  Callout, Checkbox, Eyebrow, Field, GhostButton, IconButton, MonoBadge, PrimaryButton,
  RangeSlider, SectionFold, Select, Toggle,
} from '../design/ui';
import { PinnablePanel, kc } from '@pdl-lex/design';
import { useWorkbench, type LayoutMode } from '../state/workbench';

const RELATION_LABEL: Record<RelationType, 'relationCompound' | 'relationDerivative' | 'relationFamily' | 'relationEtymology'> = {
  compound: 'relationCompound',
  derivative: 'relationDerivative',
  family: 'relationFamily',
  etymology: 'relationEtymology',
};

export function ConfigPane({ layout }: { layout: LayoutMode }) {
  const {
    t, language, meta, dataset, graph, filtered, display, busy, error,
    toggleRelation, setMinDegree, setShowLabels, setShowEdgeLabels,
    setGraphTheme, setGraphLayout, buildGraph, setDataDialogOpen, reset, panePinned, togglePane,
  } = useWorkbench();

  const n = (value: number) => formatNumber(value, language);
  const theme = getTheme(display.theme);
  const maxDegree = Math.max(2, ...graph.nodes.map((node) => node.degree));

  // Relationstypen ohne Kanten werden ausgegraut statt angeboten: family ist
  // im gesamten BDO-Bestand leer, das Häkchen könnte dort nie etwas bewirken.
  const available = new Map(RELATION_TYPES.map((type) => [
    type, graph.edges.filter((e) => e.type === type).length,
  ]));

  return (
    <PinnablePanel
      gridArea="cfg" side={layout} pinned={panePinned}
      size={layout === 'bottom' ? 340 : 380} collapsedSize={40} collapsedLabel={t.parameters}
      style={{ background: 'var(--lt-bg-2)' }}
    >
      {() => (<>
      <div style={{ padding: '12px 14px', background: 'var(--lt-bg-2)', flexShrink: 0, position: 'relative' }}>
        <span style={{ position: 'absolute', top: 10, right: 10 }}>
          <IconButton name="pin" size={22} active={panePinned} title={t.pinParameters} onClick={togglePane} />
        </span>
        <Eyebrow>{t.toolSuite}</Eyebrow>
        <h2 style={{ margin: '4px 0 0', fontSize: 16, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
          {t.appTitle}
          <MonoBadge>TEI Lex-0</MonoBadge>
        </h2>
      </div>

      <div className="cfg-scroll" style={{
        flex: 1, minHeight: 0, overflowY: 'auto',
        padding: 12, display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {/* Daten */}
        <SectionFold title={t.navData} badge={dataset ? `${n(dataset.file_count)}` : meta ? '✓' : '–'}>
          <div style={{ fontSize: 12, color: 'var(--lt-fg-3)' }}>
            {meta
              ? `${meta.title} — ${n(meta.node_count)} ${t.nodes}, ${n(meta.edge_count)} ${t.edges}`
              : dataset
                ? `${n(dataset.file_count)} ${t.filesLoaded}`
                : t.noDataYet}
          </div>
          <GhostButton icon="folder" full onClick={() => setDataDialogOpen(true)}>
            {t.dataTitle}
          </GhostButton>
          {dataset && !meta && (
            <PrimaryButton icon="play" full kbd={kc('↵')} disabled={!!busy} onClick={() => buildGraph()}>
              {busy || t.buildAction}
            </PrimaryButton>
          )}
        </SectionFold>

        {/* Relationen */}
        {meta && (
          <SectionFold title={t.relations} badge={`${display.activeRelations.size}/4`}>
            {RELATION_TYPES.map((type) => {
              const count = available.get(type) ?? 0;
              return (
                <Checkbox
                  key={type}
                  checked={display.activeRelations.has(type)}
                  onChange={() => toggleRelation(type)}
                  disabled={count === 0}
                  swatch={theme.edgeColors[type]}
                  label={t[RELATION_LABEL[type]]}
                  count={n(count)}
                />
              );
            })}
            {[...available.values()].some((count) => count === 0) && (
              <div style={{ fontSize: 11, color: 'var(--lt-fg-3)' }}>{t.relationEmptyHint}</div>
            )}
          </SectionFold>
        )}

        {/* Darstellung */}
        {meta && (
          <SectionFold title={t.displayTitle} badge={`${n(filtered.nodes.length)}`}>
            <Field label={t.minDegree} hint={t.minDegreeHint}>
              <RangeSlider
                value={display.minDegree} min={1} max={Math.min(maxDegree, 20)}
                onChange={setMinDegree} label={t.minDegree}
              />
            </Field>
            <Toggle checked={display.showLabels} onChange={setShowLabels} label={t.showLabels} />
            <Toggle checked={display.showEdgeLabels} onChange={setShowEdgeLabels} label={t.showEdgeLabels} />
            <Field label={t.graphLayout}>
              <Select<LayoutType>
                value={display.layout} onChange={setGraphLayout}
                options={[
                  { value: 'force', label: t.layoutForce },
                  { value: 'radial', label: t.layoutRadial },
                ]}
              />
            </Field>
            <Field label={t.graphTheme}>
              <Select<GraphThemeName>
                value={display.theme} onChange={setGraphTheme}
                options={Object.values(graphThemes).map((gt) => ({
                  value: gt.name,
                  label: language === 'de' ? gt.labelDe : gt.labelEn,
                }))}
              />
            </Field>
          </SectionFold>
        )}

        {error && <Callout tone="err" icon="warn">{error}</Callout>}
        {meta?.notes.map((note) => <Callout key={note} tone="warn" icon="warn">{note}</Callout>)}
      </div>

      <div style={{
        flexShrink: 0, padding: 10, borderTop: '1px solid var(--lt-line-1)',
        display: 'flex', gap: 8, background: 'var(--lt-bg-2)',
      }}>
        <GhostButton icon="refresh" onClick={reset} title={t.reset} style={{ flex: 1 }}>
          {t.reset}
        </GhostButton>
      </div>
      </>)}
    </PinnablePanel>
  );
}
