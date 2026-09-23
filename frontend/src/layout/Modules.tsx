// Die Ansichten neben dem Graphen: Einführung und Import-Bericht.

import { formatNumber } from '../config/i18n';
import { Callout, Card, GhostButton, MonoBadge, PrimaryButton } from '../design/ui';
import { useWorkbench } from '../state/workbench';

const PANE: React.CSSProperties = {
  gridArea: 'main', minHeight: 0, minWidth: 0, overflowY: 'auto',
  background: 'var(--lt-bg-0)', padding: 24,
};

export function IntroPane() {
  const { t, language, setDataDialogOpen, limits } = useWorkbench();
  const n = (value: number) => formatNumber(value, language);

  const ways = [
    { title: t.sourceUpload, text: t.uploadHint },
    { title: t.sourceDatabase, text: language === 'de'
      ? 'Aus der Wörterbuch-Datenbank auswählen — nach Wörterbuch, Buchstabe oder einzelnem Artikel. '
        + 'Angeboten wird nur, wozu eine TEI-Lex-0-Ableitung vorliegt.'
      : 'Choose from the dictionary database — by dictionary, letter or individual article. '
        + 'Only what has a TEI Lex-0 derivative is offered.' },
    { title: t.sourceImport, text: t.importHint },
    { title: t.sourceCatalogue, text: t.catalogueHint },
  ];

  return (
    <section className="lt-scroll" style={PANE}>
      <div style={{ maxWidth: 720, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>{t.appTitle}</h1>
          <p style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.55, color: 'var(--lt-fg-2)' }}>
            {language === 'de'
              ? 'Zeichnet die Verweisstruktur lexikografischer Artikel als Netzwerk: Komposita, '
                + 'Ableitungen, Wortfamilie und Etymologie. Eingabe sind TEI-Lex-0-Dateien.'
              : 'Draws the reference structure of dictionary articles as a network: compounds, '
                + 'derivatives, word family and etymology. Input is TEI Lex-0 files.'}
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
          {ways.map((way) => (
            <Card key={way.title}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 5 }}>{way.title}</div>
              <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--lt-fg-3)' }}>{way.text}</div>
            </Card>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <PrimaryButton icon="folder" onClick={() => setDataDialogOpen(true)}>{t.dataTitle}</PrimaryButton>
        </div>

        {limits && (
          <div style={{ fontSize: 11.5, color: 'var(--lt-fg-4)', fontFamily: 'var(--lt-font-mono)' }}>
            max. {limits.max_file_mb} MB/Datei · ZIP {limits.max_zip_mb} MB ·
            {' '}{n(limits.max_upload_files)} {t.files} · {n(limits.max_response_nodes)} {t.nodes}
          </div>
        )}
      </div>
    </section>
  );
}

export function ReportPane() {
  const { t, language, meta, fileProblems } = useWorkbench();
  const n = (value: number) => formatNumber(value, language);

  if (!meta) {
    return <section style={{ ...PANE, color: 'var(--lt-fg-3)', fontSize: 13 }}>{t.noDataYet}</section>;
  }

  const figures: [string, string][] = [
    [t.nodes, n(meta.node_count)],
    [t.edges, n(meta.edge_count)],
    [t.resolved, `${n(meta.resolved_node_count)} / ${n(meta.node_count)}`],
    [t.files, n(meta.file_count)],
    [t.articles, n(meta.entry_count)],
    [t.duplicateIds, n(meta.duplicate_ids)],
    [t.duration, `${(meta.duration_ms / 1000).toFixed(2)} s`],
  ].filter((row): row is [string, string] => row[1] !== '0');

  return (
    <section className="lt-scroll" style={PANE}>
      <div style={{ maxWidth: 860, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{t.reportTitle}</h2>

        <Card>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
            {figures.map(([label, value]) => (
              <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="lt-eyebrow">{label}</span>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{value}</span>
              </div>
            ))}
          </div>
        </Card>

        {meta.duplicate_ids > 0 && (
          <Callout tone="warn" icon="warn">{t.duplicateIdsHint}</Callout>
        )}
        {meta.node_count > meta.resolved_node_count && (
          <Callout tone="info" icon="info">{t.unresolvedHint}</Callout>
        )}
        {meta.notes.map((note) => <Callout key={note} tone="warn" icon="warn">{note}</Callout>)}

        {fileProblems.length === 0
          ? <Callout tone="primary" icon="check">{t.reportEmpty}</Callout>
          : (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ background: 'var(--lt-bg-1)' }}>
                    <th style={{ textAlign: 'left', padding: '9px 12px', fontWeight: 600 }}>{t.reportFile}</th>
                    <th style={{ textAlign: 'left', padding: '9px 12px', fontWeight: 600 }}>{t.reportProblem}</th>
                  </tr>
                </thead>
                <tbody>
                  {fileProblems.map((file) => (
                    <tr key={file.filename} style={{ borderTop: '1px solid var(--lt-line-1)' }}>
                      <td style={{ padding: '7px 12px', fontFamily: 'var(--lt-font-mono)', fontSize: 11.5 }}>
                        {file.filename}
                      </td>
                      <td style={{ padding: '7px 12px', color: 'var(--lt-err)' }}>{file.error}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <MonoBadge>{meta.id}</MonoBadge>
          <MonoBadge>{meta.created_at}</MonoBadge>
          <div style={{ flex: 1 }} />
          <GhostButton icon="layers" onClick={() => undefined} disabled>{t.navGraph}</GhostButton>
        </div>
      </div>
    </section>
  );
}
