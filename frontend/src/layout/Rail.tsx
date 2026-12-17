// Modul-Leiste, 248 px angeheftet (Standard) / 56 px gelöst, KONVENTIONEN §13.

import { Icon, PinnablePanel, type IconName } from '@pdl-lex/design';
import { IconButton } from '../design/ui';
import { useWorkbench, type ModuleId } from '../state/workbench';

type LabelKey = 'navIntro' | 'navGraph' | 'navReport' | 'navData';

type Entry =
  | { kind: 'module'; id: ModuleId; icon: IconName; label: LabelKey }
  | { kind: 'action'; id: 'data'; icon: IconName; label: LabelKey };

const ENTRIES: Entry[] = [
  { kind: 'module', id: 'intro', icon: 'book', label: 'navIntro' },
  { kind: 'action', id: 'data', icon: 'folder', label: 'navData' },
  { kind: 'module', id: 'graph', icon: 'layers', label: 'navGraph' },
  { kind: 'module', id: 'report', icon: 'table', label: 'navReport' },
];

export function Rail() {
  const { t, activeModule, setActiveModule, railPinned, toggleRail, setDataDialogOpen, meta } = useWorkbench();
  const pick = (entry: Entry) => {
    if (entry.kind === 'action') setDataDialogOpen(true);
    else setActiveModule(entry.id);
  };

  return (
    <PinnablePanel
      as="nav" gridArea="rail" side="left" pinned={railPinned} size={248} collapsedSize={56}
      style={{ background: 'var(--lt-bg-0)' }}
      innerStyle={{ padding: 8, gap: 4 }}
    >
      {(expanded) => (<>
        {expanded && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '2px 4px 8px',
          }}>
            <span className="lt-eyebrow" style={{ flex: 1 }}>{t.navigation}</span>
            <IconButton
              name="pin" size={22} active={railPinned}
              title={t.pinNavigation} onClick={toggleRail}
            />
          </div>
        )}

        {ENTRIES.map((entry) => {
          const active = entry.kind === 'module' && activeModule === entry.id;
          const disabled = entry.kind === 'module' && entry.id !== 'intro' && !meta;
          return (
            <button
              key={entry.id} type="button" disabled={disabled}
              onClick={() => !disabled && pick(entry)}
              title={expanded ? undefined : t[entry.label]}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                height: 40, padding: expanded ? '0 10px' : 0,
                justifyContent: expanded ? 'flex-start' : 'center',
                background: active ? 'var(--lt-primary-soft)' : 'transparent',
                border: `1px solid ${active ? 'var(--lt-primary-line)' : 'transparent'}`,
                borderRadius: 'var(--lt-r-sm)',
                color: disabled ? 'var(--lt-fg-4)' : active ? 'var(--lt-primary)' : 'var(--lt-fg-2)',
                cursor: disabled ? 'default' : 'pointer',
                fontSize: 12.5, fontWeight: active ? 600 : 500, width: '100%',
              }}
            >
              <Icon name={entry.icon} size={16} />
              {expanded && <span>{t[entry.label]}</span>}
            </button>
          );
        })}
      </>)}
    </PinnablePanel>
  );
}
