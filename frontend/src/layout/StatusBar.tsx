// Statuszeile, 32 px (Handoff §5). Sie trägt genau die Angaben, die sonst
// unsichtbar blieben: woher die Daten stammen, wie groß der Graph ist, wie
// viele Knoten nur Verweisziel sind und ob die Datenbank überhaupt bereit ist.

import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { IndexStatus } from '../api/types';
import { formatNumber } from '../config/i18n';
import { Kbd } from '../design/widgets';
import { kc } from '@pdl-lex/design';
import { useWorkbench } from '../state/workbench';

function Dot({ tone }: { tone: 'ok' | 'warn' | 'off' }) {
  const color = tone === 'ok' ? 'var(--lt-primary)' : tone === 'warn' ? 'var(--lt-warn)' : 'var(--lt-fg-4)';
  return <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }} />;
}

function Item({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <span title={title} style={{
      display: 'flex', alignItems: 'center', gap: 6,
      padding: '0 12px', borderRight: '1px solid var(--lt-line-1)',
      height: '100%', whiteSpace: 'nowrap',
    }}>{children}</span>
  );
}

export function StatusBar() {
  const { t, language, dataset, meta, filtered, graph, serverMinDegree, busy, progress } = useWorkbench();
  const [db, setDb] = useState<IndexStatus | null>(null);

  useEffect(() => { api.dbStatus().then(setDb).catch(() => setDb(null)); }, []);

  const n = (value: number) => formatNumber(value, language);
  const unresolved = meta ? graph.nodes.filter((node) => !node.resolved).length : 0;

  return (
    <footer style={{
      gridArea: 'stat', display: 'flex', alignItems: 'center',
      background: 'var(--lt-bg-0)', borderTop: '1px solid var(--lt-line-1)',
      fontFamily: 'var(--lt-font-mono)', fontSize: 11, color: 'var(--lt-fg-3)',
      overflow: 'hidden',
    }}>
      <Item>
        <Dot tone={dataset || meta ? 'ok' : 'off'} />
        {t.dataStatus}:{' '}
        {meta
          ? `${meta.title || t.none} · ${t[`sourceKind${meta.source_kind[0].toUpperCase()}${meta.source_kind.slice(1)}` as
              'sourceKindUpload' | 'sourceKindDatabase' | 'sourceKindImported' | 'sourceKindSeed']}`
          : dataset
            ? `${n(dataset.file_count)} ${t.files}`
            : t.none}
      </Item>

      {meta && (
        <Item title={`${t.shown}: ${n(filtered.nodes.length)} ${t.ofTotal} ${n(graph.nodes.length)}`}>
          {n(filtered.nodes.length)} {t.nodes} · {n(filtered.edges.length)} {t.edges}
        </Item>
      )}

      {meta && unresolved > 0 && (
        <Item title={t.unresolvedHint}>
          {t.unresolved}: {n(unresolved)}
        </Item>
      )}

      {meta && meta.duplicate_ids > 0 && (
        <Item title={t.duplicateIdsHint}>
          <Dot tone="warn" />{t.duplicateIds}: {n(meta.duplicate_ids)}
        </Item>
      )}

      {serverMinDegree > 1 && (
        <Item title={t.minDegreeHint}>
          <Dot tone="warn" />{t.minDegree} ≥ {serverMinDegree}
        </Item>
      )}

      <Item title={!db?.configured ? t.dbNotConfigured
        : db.reachable === false ? `${t.dbUnreachable} ${db.db_error ?? ''}`
          : db.db_error ? `${t.dbQueryFailed} ${db.db_error}`
            : db.tl0_available === false ? t.dbNoTl0Found
              : `${t.dbReached}${db.built ? '' : ` · ${t.dbNotBuilt}`}`}>
        <Dot tone={!db?.configured || db.reachable === false ? 'off'
          : db.built && db.tl0_count > 0 && !db.db_error ? 'ok' : 'warn'} />
        TL0: {db?.built ? `${n(db.tl0_count)} / ${n(db.article_count)}` : '–'}
      </Item>

      {busy && (
        <Item>
          <Dot tone="warn" />
          {busy}{progress && progress.total > 0 ? ` ${n(progress.done)} / ${n(progress.total)}` : ''}
        </Item>
      )}

      <span style={{ flex: 1 }} />
      <span style={{ padding: '0 12px', display: 'flex', alignItems: 'center', gap: 6 }}>
        <Kbd>{kc('K')}</Kbd> {t.commands}
      </span>
      <span style={{ padding: '0 10px', color: 'var(--lt-fg-4)', borderLeft: '1px solid var(--lt-line-1)' }}>v{__APP_VERSION__}</span>
    </footer>
  );
}
