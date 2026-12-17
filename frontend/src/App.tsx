// Werkbank-Raster nach dem Handoff: Kopfzeile 44, Leiste 56↔248,
// Konfigurator 380, Statuszeile 32 — in drei umschaltbaren Anordnungen.

import { useEffect, useState, type CSSProperties } from 'react';
import '@pdl-lex/design/tokens.css';
import './styles/app.css';
import { useIsMobile } from '@pdl-lex/design';
import { CommandPalette } from './layout/CommandPalette';
import { ConfigPane } from './layout/ConfigPane';
import { DataDialog } from './layout/DataDialog';
import { Header } from './layout/Header';
import { MobileView } from './layout/Mobile';
import { IntroPane, ReportPane } from './layout/Modules';
import { Rail } from './layout/Rail';
import { ResultsPane } from './layout/ResultsPane';
import { StatusBar } from './layout/StatusBar';
import { WorkbenchProvider, useWorkbench, type LayoutMode } from './state/workbench';

function gridFor(layout: LayoutMode, railWidth: number, cfgSize: number | null): CSSProperties {
  const cfgW = cfgSize == null ? '380px' : `${cfgSize}px`;
  if (layout === 'right') {
    return {
      gridTemplateColumns: `${railWidth}px 1fr ${cfgW}`,
      gridTemplateRows: '44px 1fr 32px',
      gridTemplateAreas: '"head head head" "rail main cfg" "stat stat stat"',
    };
  }
  if (layout === 'bottom') {
    return {
      gridTemplateColumns: `${railWidth}px 1fr`,
      gridTemplateRows: `44px ${cfgSize == null ? 'minmax(280px, 42%)' : `${cfgSize}px`} 1fr 32px`,
      gridTemplateAreas: '"head head" "rail cfg" "rail main" "stat stat"',
    };
  }
  return {
    gridTemplateColumns: `${railWidth}px ${cfgW} 1fr`,
    gridTemplateRows: '44px 1fr 32px',
    gridTemplateAreas: '"head head head" "rail cfg main" "stat stat stat"',
  };
}

function Workbench() {
  const {
    layout, railPinned, panePinned, activeModule, dataDialogOpen, buildGraph, dataset, meta,
  } = useWorkbench();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (dataset && !meta) void buildGraph();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [buildGraph, dataset, meta]);

  if (isMobile) {
    return (
      <>
        <MobileView />
        {dataDialogOpen && <DataDialog />}
      </>
    );
  }

  return (
    <div style={{
      width: '100%', height: '100%', display: 'grid',
      color: 'var(--lt-fg-1)', background: 'var(--lt-bg-1)',
      transition: 'grid-template-columns .18s ease',
      ...gridFor(layout, railPinned ? 248 : 56, panePinned ? null : 40),
    }}>
      <Header onOpenPalette={() => setPaletteOpen(true)} />
      <Rail />
      <ConfigPane layout={layout} />
      {activeModule === 'intro' && <IntroPane />}
      {activeModule === 'graph' && <ResultsPane />}
      {activeModule === 'report' && <ReportPane />}
      <StatusBar />
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      {dataDialogOpen && <DataDialog />}
    </div>
  );
}

export default function App() {
  return (
    <WorkbenchProvider>
      <Workbench />
    </WorkbenchProvider>
  );
}
