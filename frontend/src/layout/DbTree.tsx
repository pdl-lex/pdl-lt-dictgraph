// Baum für den Datenbank-Tab: Wörterbuch → Buchstabe → Artikel.
//
// Gegenüber der Vorlage (pdl-lt-dictconsistency_v2) zeigt jede Ebene mit, wie
// viele Artikel überhaupt Relationen tragen. Ohne diese Zahl wählt jemand
// 73.950 wbf-Artikel aus und bekommt einen leeren Graphen: wbf trägt im
// gesamten Bestand keine einzige Relation, dibs nur Etymologie.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ApiError, api } from '../api/client';
import type { ArticleSummary, DbSelection, ResourceSummary, SearchHit } from '../api/types';
import { formatNumber } from '../config/i18n';
import { Icon } from '../design/icons';
import { Callout, MonoBadge, inputStyle } from '../design/ui';
import { useWorkbench } from '../state/workbench';

// Trennzeichen für zusammengesetzte Schlüssel. Ein Zeichen, das in keiner
// resource_id und keinem source_path vorkommen kann.
const SEP = String.fromCharCode(0);
const letterKey = (resource: string, letter: string) => `${resource}${SEP}${letter}`;
const articleKey = (resource: string, path: string) => `${resource}${SEP}${path}`;
const splitKey = (key: string): [string, string] => {
  const i = key.indexOf(SEP);
  return [key.slice(0, i), key.slice(i + 1)];
};
const letterOfPath = (sourcePath: string) => sourcePath.split('/')[1] ?? '';

const rowStyle: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px',
  borderRadius: 'var(--lt-r-sm)', cursor: 'pointer', minWidth: 0,
};

const labelStyle: CSSProperties = {
  flex: 1, fontSize: 12.5, minWidth: 0,
  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
};

function Chevron({ open, onClick }: { open: boolean; onClick: () => void }) {
  // Der Chevron sitzt in einem <label> mit Checkbox-Kind: Ein Klick aktiviert
  // die Checkbox nativ mit, unabhängig von stopPropagation() — das verhindert
  // nur das JS-Bubbling, nicht die Label-Aktivierung des Browsers. Allein
  // preventDefault() unterdrückt sie.
  return (
    <span
      style={{ width: 16, display: 'flex', justifyContent: 'center', color: 'var(--lt-fg-4)', flexShrink: 0 }}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}
    >
      <Icon name={open ? 'chevDown' : 'chevron'} size={11} />
    </span>
  );
}

export function DbTree({ onChange }: { onChange: (selection: DbSelection, count: number) => void }) {
  const { t, language } = useWorkbench();
  const n = useCallback((value: number) => formatNumber(value, language), [language]);

  const [tree, setTree] = useState<ResourceSummary[] | null>(null);
  const [message, setMessage] = useState<{ tone: 'warn' | 'err'; text: string } | null>(null);
  const [openResources, setOpenResources] = useState<Set<string>>(new Set());
  const [openLetters, setOpenLetters] = useState<Set<string>>(new Set());
  const [articles, setArticles] = useState<Record<string, ArticleSummary[]>>({});

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [selResources, setSelResources] = useState<Set<string>>(new Set());
  const [selLetters, setSelLetters] = useState<Set<string>>(new Set());
  const [selArticles, setSelArticles] = useState<Set<string>>(new Set());

  useEffect(() => {
    // Erst der Live-Status: Nur er unterscheidet „nicht erreichbar" von
    // „erreicht, aber keine TL0-Daten" — der Baum selbst kommt aus dem
    // Index-Cache und wüsste davon nichts.
    api.dbStatus()
      .then((status) => {
        const blocked = !status.configured ? t.dbNotConfigured
          : status.reachable === false ? `${t.dbUnreachable} ${status.db_error ?? ''}`
            : status.db_error ? `${t.dbQueryFailed} ${status.db_error}`
              : status.tl0_available === false ? t.dbNoTl0Found
                : null;
        if (blocked) {
          setTree([]);
          setMessage({ tone: status.tl0_available === false ? 'warn' : 'err', text: blocked.trim() });
          return null;
        }
        return api.dbTree();
      })
      .then((data) => {
        if (!data) return;
        setTree(data);
        if (data.length === 0) setMessage({ tone: 'warn', text: t.dbNoResources });
        else if (data.every((r) => r.tl0_count === 0)) setMessage({ tone: 'warn', text: t.dbNoTl0 });
      })
      .catch((e) => {
        setTree([]);
        const text = e instanceof ApiError && e.status === 409 ? t.dbNotBuilt
          : e instanceof ApiError && e.status === 503 ? t.dbNotConfigured
            : e instanceof Error ? e.message : String(e);
        setMessage({ tone: 'err', text });
      });
  }, [t]);

  // Entprellte Suche. Das Leeren des Feldes wird im Ereignis selbst behandelt
  // (siehe `onSearchChange`) — ein `setHits(null)` im Effektkörper löste eine
  // zweite Renderrunde aus, für die es keinen Grund gibt.
  useEffect(() => {
    if (!query.trim()) return;
    const timer = setTimeout(() => {
      api.dbSearch(query.trim()).then(setHits).catch(() => setHits([]));
    }, 250);
    searchTimer.current = timer;
    return () => clearTimeout(timer);
  }, [query]);

  const onSearchChange = (value: string) => {
    setQuery(value);
    if (!value.trim()) {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      setHits(null);
    }
  };

  const selectedCount = useMemo(() => {
    if (!tree) return 0;
    let total = 0;
    for (const resource of tree) {
      if (selResources.has(resource.resource_id)) { total += resource.tl0_count; continue; }
      for (const letter of resource.letters) {
        if (selLetters.has(letterKey(resource.resource_id, letter.letter))) total += letter.tl0_count;
      }
    }
    // Einzelartikel nur zählen, wenn sie nicht schon über Ressource oder
    // Buchstabe enthalten sind — sonst zählt dieselbe Datei doppelt.
    for (const key of selArticles) {
      const [resource, path] = splitKey(key);
      if (selResources.has(resource)) continue;
      if (selLetters.has(letterKey(resource, letterOfPath(path)))) continue;
      total += 1;
    }
    return total;
  }, [tree, selResources, selLetters, selArticles]);

  useEffect(() => {
    onChange({
      resource_ids: [...selResources],
      resource_letters: [...selLetters].map(splitKey),
      articles: [...selArticles].map(splitKey),
    }, selectedCount);
  }, [selResources, selLetters, selArticles, selectedCount, onChange]);

  function toggle<T>(set: Set<T>, value: T, apply: (next: Set<T>) => void) {
    const next = new Set(set);
    if (next.has(value)) next.delete(value); else next.add(value);
    apply(next);
  }

  const openLetter = async (resource: string, letter: string) => {
    const key = letterKey(resource, letter);
    toggle(openLetters, key, setOpenLetters);
    if (!articles[key]) {
      const loaded = await api.dbLetter(resource, letter).catch(() => []);
      setArticles((prev) => ({ ...prev, [key]: loaded }));
    }
  };

  if (tree === null) return <div style={{ padding: 12, fontSize: 12.5 }}>{t.loading}</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
      {message && <Callout tone={message.tone} icon="warn">{message.text}</Callout>}

      {tree.length > 0 && (
        <input
          value={query} onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t.dbSearchPlaceholder} style={inputStyle}
        />
      )}

      <div className="lt-scroll" style={{ maxHeight: '42vh', overflowY: 'auto', minHeight: 0 }}>
        {hits !== null ? (
          hits.length === 0
            ? <div style={{ padding: 8, fontSize: 12.5, color: 'var(--lt-fg-3)' }}>—</div>
            : hits.map((hit) => {
              const key = articleKey(hit.resource_id, hit.source_path);
              return (
                <label key={key} style={{ ...rowStyle, opacity: hit.has_tl0 ? 1 : 0.45 }}>
                  <input
                    type="checkbox" disabled={!hit.has_tl0}
                    checked={selArticles.has(key)}
                    onChange={() => toggle(selArticles, key, setSelArticles)}
                    style={{ accentColor: 'var(--lt-primary)' }}
                  />
                  <span style={labelStyle}>{hit.lemma || hit.article_id}</span>
                  <MonoBadge>{hit.resource_id} · {hit.letter}</MonoBadge>
                </label>
              );
            })
        ) : tree.map((resource) => {
          const open = openResources.has(resource.resource_id);
          const barren = resource.relation_article_count === 0;
          return (
            <div key={resource.resource_id}>
              <label style={{ ...rowStyle, opacity: resource.tl0_count === 0 ? 0.45 : 1 }}>
                <Chevron
                  open={open}
                  onClick={() => toggle(openResources, resource.resource_id, setOpenResources)}
                />
                <input
                  type="checkbox" disabled={resource.tl0_count === 0}
                  checked={selResources.has(resource.resource_id)}
                  onChange={() => toggle(selResources, resource.resource_id, setSelResources)}
                  style={{ accentColor: 'var(--lt-primary)' }}
                />
                <span style={{ ...labelStyle, fontWeight: 600 }}>
                  {resource.label || resource.resource_id}
                </span>
                <MonoBadge>
                  {n(resource.article_count)} · {n(resource.relation_article_count)} {t.dbWithRelations}
                </MonoBadge>
              </label>

              {open && barren && (
                <div style={{ padding: '2px 8px 6px 34px' }}>
                  <Callout tone="warn" icon="warn">{t.dbNoRelationsWarning}</Callout>
                </div>
              )}

              {open && resource.letters.map((letter) => {
                const key = letterKey(resource.resource_id, letter.letter);
                const letterOpen = openLetters.has(key);
                const wholeResource = selResources.has(resource.resource_id);
                return (
                  <div key={key}>
                    <label style={{ ...rowStyle, paddingLeft: 26, opacity: letter.tl0_count === 0 ? 0.45 : 1 }}>
                      <Chevron
                        open={letterOpen}
                        onClick={() => openLetter(resource.resource_id, letter.letter)}
                      />
                      <input
                        type="checkbox" disabled={letter.tl0_count === 0 || wholeResource}
                        checked={wholeResource || selLetters.has(key)}
                        onChange={() => toggle(selLetters, key, setSelLetters)}
                        style={{ accentColor: 'var(--lt-primary)' }}
                      />
                      <span style={labelStyle}>{letter.letter}</span>
                      <MonoBadge>
                        {n(letter.article_count)} · {n(letter.relation_article_count)}
                      </MonoBadge>
                    </label>

                    {letterOpen && (articles[key] ?? []).map((article) => {
                      const aKey = articleKey(resource.resource_id, article.source_path);
                      const covered = wholeResource || selLetters.has(key);
                      return (
                        <label
                          key={aKey}
                          style={{ ...rowStyle, paddingLeft: 52, opacity: article.has_tl0 ? 1 : 0.45 }}
                        >
                          <input
                            type="checkbox" disabled={!article.has_tl0 || covered}
                            checked={covered || selArticles.has(aKey)}
                            onChange={() => toggle(selArticles, aKey, setSelArticles)}
                            style={{ accentColor: 'var(--lt-primary)' }}
                          />
                          <span style={{ ...labelStyle, fontSize: 12 }}>
                            {article.lemma || article.article_id}
                          </span>
                          {article.relation_count > 0 && <MonoBadge>{n(article.relation_count)}</MonoBadge>}
                        </label>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
