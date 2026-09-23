// Modul-Leiste, 56 px eingeklappt / 248 px angeheftet (Handoff §2).

import { useState } from 'react';
import { Icon, type IconName } from '../design/icons';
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
  const [hovered, setHovered] = useState(false);
  const expanded = railPinned || hovered;

  const pick = (entry: Entry) => {
    if (entry.kind === 'action') setDataDialogOpen(true);
    else setActiveModule(entry.id);
    setHovered(false);
  };

  return (
    <nav
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        gridArea: 'rail', position: 'relative',
        background: 'var(--lt-bg-0)', borderRight: '1px solid var(--lt-line-1)',
        display: 'flex', flexDirection: 'column',
      }}
    >
      <div style={{
        position: expanded && !railPinned ? 'absolute' : 'static',
        top: 0, left: 0, zIndex: 60,
        width: expanded ? 248 : 56, height: '100%',
        background: 'var(--lt-bg-0)',
        boxShadow: expanded && !railPinned ? 'var(--lt-shadow-pop)' : undefined,
        borderRight: expanded && !railPinned ? '1px solid var(--lt-line-1)' : undefined,
        display: 'flex', flexDirection: 'column', padding: 8, gap: 4,
        transition: 'width .18s ease',
      }}>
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
      </div>
    </nav>
  );
}
