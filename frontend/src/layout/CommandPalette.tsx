// Befehlspalette (Handoff §6): 580 px, mittig oben, voll tastaturbedienbar.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, kc, type IconName } from '@pdl-lex/design';
import { Kbd } from '../design/widgets';
import { useWorkbench } from '../state/workbench';

interface Command {
  group: string;
  label: string;
  icon: IconName;
  hint?: string;
  run: () => void;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const {
    t, meta, setDataDialogOpen, setActiveModule, setLayout, toggleTheme,
    setLanguage, language, buildGraph, dataset, reset, toggleRail, togglePane,
  } = useWorkbench();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const commands = useMemo<Command[]>(() => {
    const act = (fn: () => void) => () => { fn(); onClose(); };
    const list: Command[] = [
      { group: t.navStart, label: t.dataTitle, icon: 'folder', hint: t.navData, run: act(() => setDataDialogOpen(true)) },
      { group: t.navStart, label: t.navIntro, icon: 'book', run: act(() => setActiveModule('intro')) },
    ];
    if (dataset && !meta) {
      list.push({ group: t.navStart, label: t.buildAction, icon: 'play', hint: kc('↵'), run: act(() => void buildGraph()) });
    }
    if (meta) {
      list.push(
        { group: t.navGraph, label: t.navGraph, icon: 'layers', run: act(() => setActiveModule('graph')) },
        { group: t.navGraph, label: t.reportTitle, icon: 'table', run: act(() => setActiveModule('report')) },
      );
    }
    list.push(
      { group: t.layout, label: t.layoutLeft, icon: 'panelL', run: act(() => setLayout('left')) },
      { group: t.layout, label: t.layoutRight, icon: 'panelR', run: act(() => setLayout('right')) },
      { group: t.layout, label: t.layoutTop, icon: 'panelT', run: act(() => setLayout('bottom')) },
      { group: t.layout, label: t.pinNavigation, icon: 'pin', run: act(toggleRail) },
      { group: t.layout, label: t.pinParameters, icon: 'pin', run: act(togglePane) },
      { group: t.theme, label: `${t.themeLight} / ${t.themeDark}`, icon: 'sun', run: act(toggleTheme) },
      { group: t.language, label: language === 'de' ? 'English' : 'Deutsch', icon: 'settings', run: act(() => setLanguage(language === 'de' ? 'en' : 'de')) },
      { group: t.navStart, label: t.reset, icon: 'refresh', run: act(reset) },
    );
    return list;
  }, [t, meta, dataset, language, onClose, setDataDialogOpen, setActiveModule,
      setLayout, toggleTheme, setLanguage, buildGraph, reset, toggleRail, togglePane]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? commands.filter((c) => `${c.group} ${c.label}`.toLowerCase().includes(q)) : commands;
  }, [commands, query]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, visible.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); visible[cursor]?.run(); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  let lastGroup = '';

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        background: 'rgba(8,12,10,0.42)', backdropFilter: 'blur(1.5px)',
        display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: '10vh',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={t.commands}
        style={{
          width: 'min(580px, 92vw)', background: 'var(--lt-bg-0)',
          border: '1px solid var(--lt-line-2)', borderRadius: 'var(--lt-r-md)',
          boxShadow: 'var(--lt-shadow-pop)', overflow: 'hidden',
        }}
      >
        <div style={{
          display: 'flex', alignItems: 'center', gap: 9, padding: '11px 13px',
          borderBottom: '1px solid var(--lt-line-1)',
        }}>
          <Icon name="search" size={14} style={{ color: 'var(--lt-fg-3)' }} />
          <input
            ref={inputRef} value={query}
            onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
            onKeyDown={onKeyDown} placeholder={t.commandPlaceholder}
            style={{
              flex: 1, border: 0, outline: 'none', background: 'transparent',
              fontSize: 14, color: 'var(--lt-fg-1)',
            }}
          />
          <Kbd>Esc</Kbd>
        </div>

        <div className="lt-scroll" style={{ maxHeight: '50vh', overflowY: 'auto', padding: 6 }}>
          {visible.length === 0 && (
            <div style={{ padding: 14, fontSize: 12.5, color: 'var(--lt-fg-3)' }}>—</div>
          )}
          {visible.map((command, i) => {
            const header = command.group !== lastGroup ? command.group : null;
            lastGroup = command.group;
            return (
              <div key={`${command.group}-${command.label}`}>
                {header && <div className="lt-eyebrow" style={{ padding: '8px 8px 4px' }}>{header}</div>}
                <button
                  type="button"
                  onMouseEnter={() => setCursor(i)}
                  onClick={command.run}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 9, width: '100%',
                    padding: '7px 9px', borderRadius: 'var(--lt-r-sm)', border: 0,
                    background: i === cursor ? 'var(--lt-primary-soft)' : 'transparent',
                    color: i === cursor ? 'var(--lt-primary)' : 'var(--lt-fg-1)',
                    cursor: 'pointer', fontSize: 13, textAlign: 'left',
                  }}
                >
                  <Icon name={command.icon} size={14} />
                  <span style={{ flex: 1 }}>{command.label}</span>
                  {command.hint && <Kbd>{command.hint}</Kbd>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
