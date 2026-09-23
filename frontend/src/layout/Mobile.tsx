// Mobilansicht (Handoff, Abschnitt „Mobil-Ansicht"): das Werkbank-Raster wird
// zu einer gestapelten, scrollbaren Spalte. Keine Befehlspalette, kein
// Anordnungsschalter — Navigation, Darstellung und Sprache ziehen ins
// Schiebemenü. Die Primäraktion bleibt in der Kopfzeile sichtbar.

import { useState } from 'react';
import { formatNumber } from '../config/i18n';
import type { UILanguage } from '../config/i18n';
import { Icon, Logo } from '../design/icons';
import {
  Callout, Card, GhostButton, IconButton, MonoBadge, PrimaryButton, SectionFold, Toggle,
} from '../design/ui';
import { GraphCanvas } from '../graph/GraphCanvas';
import { getTheme } from '../graph/graphThemes';
import { RELATION_TYPES, type RelationType } from '../graph/types';
import { useWorkbench, type ModuleId } from '../state/workbench';

const RELATION_LABEL: Record<RelationType, 'relationCompound' | 'relationDerivative' | 'relationFamily' | 'relationEtymology'> = {
  compound: 'relationCompound',
  derivative: 'relationDerivative',
  family: 'relationFamily',
  etymology: 'relationEtymology',
};

export function MobileView() {
  const {
    t, language, setLanguage, theme, toggleTheme, meta, dataset, filtered, graph,
    display, busy, error, toggleRelation, setShowLabels, setDataDialogOpen,
    buildGraph, activeModule, setActiveModule, reset,
  } = useWorkbench();
  const [menuOpen, setMenuOpen] = useState(false);
  const n = (value: number) => formatNumber(value, language);
  const graphTheme = getTheme(display.theme);

  const modules: { id: ModuleId; label: string }[] = [
    { id: 'intro', label: t.navIntro },
    { id: 'graph', label: t.navGraph },
    { id: 'report', label: t.navReport },
  ];

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100%',
      background: 'var(--lt-bg-1)', color: 'var(--lt-fg-1)',
    }}>
      {/* Kopfzeile 52 px, Hit-Targets ≥ 44 px */}
      <header style={{
        height: 52, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8,
        padding: '0 8px', background: 'var(--lt-bg-0)',
        borderBottom: '1px solid var(--lt-line-1)',
      }}>
        <button
          type="button" onClick={() => setMenuOpen(true)} aria-label={t.menu}
          style={{
            width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'transparent', border: 0, color: 'var(--lt-fg-2)', cursor: 'pointer',
          }}
        >
          <Icon name="menu" size={18} />
        </button>
        <Logo size={16} />
        <span style={{
          flex: 1, fontSize: 12.5, color: 'var(--lt-fg-2)', minWidth: 0,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {t.appTitle}{meta ? ` / ${meta.title}` : ''}
        </span>
        {dataset && !meta
          ? <PrimaryButton icon="play" disabled={!!busy} onClick={() => void buildGraph()}>{t.buildAction}</PrimaryButton>
          : <PrimaryButton icon="folder" onClick={() => setDataDialogOpen(true)}>{t.navData}</PrimaryButton>}
      </header>

      <div className="lt-scroll" style={{
        flex: 1, minHeight: 0, overflowY: 'auto',
        padding: 12, display: 'flex', flexDirection: 'column', gap: 12,
      }}>
        {error && <Callout tone="err" icon="warn">{error}</Callout>}

        {!meta && activeModule !== 'report' && (
          <Card>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{t.appTitle}</div>
            <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--lt-fg-3)' }}>
              {dataset ? `${n(dataset.file_count)} ${t.filesLoaded}` : t.noDataYet}
            </div>
          </Card>
        )}

        {meta && (
          <>
            <SectionFold title={t.stats} badge={`${n(filtered.nodes.length)}`} defaultOpen={false}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                {([[t.nodes, n(filtered.nodes.length)], [t.edges, n(filtered.edges.length)],
                   [t.resolved, n(meta.resolved_node_count)]] as [string, string][]).map(([label, value]) => (
                  <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span className="lt-eyebrow">{label}</span>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{value}</span>
                  </div>
                ))}
              </div>
            </SectionFold>

            <SectionFold title={t.relations} badge={`${display.activeRelations.size}/4`} defaultOpen={false}>
              {RELATION_TYPES.map((type) => {
                const count = graph.edges.filter((e) => e.type === type).length;
                return (
                  <label
                    key={type}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, minHeight: 44,
                      opacity: count === 0 ? 0.45 : 1,
                    }}
                  >
                    <input
                      type="checkbox" disabled={count === 0}
                      checked={display.activeRelations.has(type)}
                      onChange={() => toggleRelation(type)}
                      style={{ accentColor: 'var(--lt-primary)', width: 18, height: 18 }}
                    />
                    <span style={{
                      width: 10, height: 10, borderRadius: 2, background: graphTheme.edgeColors[type],
                    }} />
                    <span style={{ flex: 1, fontSize: 13 }}>{t[RELATION_LABEL[type]]}</span>
                    <MonoBadge>{n(count)}</MonoBadge>
                  </label>
                );
              })}
            </SectionFold>

            <SectionFold title={t.displayTitle} defaultOpen={false}>
              <Toggle checked={display.showLabels} onChange={setShowLabels} label={t.showLabels} />
            </SectionFold>

            <Card style={{ padding: 0, height: '55vh', overflow: 'hidden' }}>
              {filtered.nodes.length === 0
                ? (
                  <div style={{ padding: 16 }}>
                    <Callout tone="warn" icon="warn">{t.buildEmpty}</Callout>
                  </div>
                )
                : <GraphCanvas data={filtered} config={display} />}
            </Card>
          </>
        )}
      </div>

      <footer style={{
        height: 34, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8,
        padding: '0 12px', background: 'var(--lt-bg-0)',
        borderTop: '1px solid var(--lt-line-1)',
        fontFamily: 'var(--lt-font-mono)', fontSize: 10.5, color: 'var(--lt-fg-3)',
      }}>
        <span>{t.dataStatus}: {meta ? meta.title : dataset ? `${n(dataset.file_count)} ${t.files}` : t.none}</span>
        <span style={{ flex: 1 }} />
        {busy && <span>{busy}</span>}
      </footer>

      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(8,12,10,0.42)' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 316, maxWidth: '86vw', height: '100%', background: 'var(--lt-bg-0)',
              boxShadow: 'var(--lt-shadow-pop)', display: 'flex', flexDirection: 'column',
              padding: 12, gap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingBottom: 8 }}>
              <span className="lt-eyebrow" style={{ flex: 1 }}>{t.navigation}</span>
              <IconButton name="x" size={32} onClick={() => setMenuOpen(false)} title={t.close} />
            </div>

            {modules.map((module) => {
              const disabled = module.id !== 'intro' && !meta;
              return (
                <button
                  key={module.id} type="button" disabled={disabled}
                  onClick={() => { setActiveModule(module.id); setMenuOpen(false); }}
                  style={{
                    display: 'flex', alignItems: 'center', minHeight: 44, padding: '0 10px',
                    background: activeModule === module.id ? 'var(--lt-primary-soft)' : 'transparent',
                    border: 0, borderRadius: 'var(--lt-r-sm)', width: '100%',
                    color: disabled ? 'var(--lt-fg-4)' : activeModule === module.id ? 'var(--lt-primary)' : 'var(--lt-fg-1)',
                    fontSize: 13.5, textAlign: 'left', cursor: disabled ? 'default' : 'pointer',
                  }}
                >
                  {module.label}
                </button>
              );
            })}

            <div style={{ height: 1, background: 'var(--lt-line-1)', margin: '8px 0' }} />

            <div style={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>
              <Toggle checked={theme === 'dark'} onChange={toggleTheme} label={t.themeDark} />
            </div>

            <div style={{ minHeight: 44, display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ flex: 1, fontSize: 12.5 }}>{t.language}</span>
              <select
                value={language} onChange={(e) => setLanguage(e.target.value as UILanguage)}
                style={{
                  height: 36, padding: '0 8px', fontSize: 13,
                  background: 'var(--lt-bg-1)', color: 'var(--lt-fg-1)',
                  border: '1px solid var(--lt-line-2)', borderRadius: 'var(--lt-r-sm)',
                }}
              >
                <option value="de">Deutsch</option>
                <option value="en">English</option>
              </select>
            </div>

            <div style={{ flex: 1 }} />
            <GhostButton icon="refresh" full onClick={() => { reset(); setMenuOpen(false); }}>
              {t.reset}
            </GhostButton>
          </div>
        </div>
      )}
    </div>
  );
}
