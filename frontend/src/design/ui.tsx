// Bausteine nach dem Design-Handoff (pdl-lib-design/design_handoff_tools).
//
// Alle Farben kommen aus --lt-*; fest verdrahtete Hexwerte sind hier ein
// Fehler. Die Ausnahme ist der Graph selbst — siehe graph/graphThemes.ts.

import {
  useEffect, useRef, useState,
  type CSSProperties, type ReactNode,
} from 'react';
import { Icon, type IconName } from '@pdl-lex/design';
import { Kbd } from './widgets';

// ── Flächen ─────────────────────────────────────────────────────────────────

export const cardStyle: CSSProperties = {
  background: 'var(--lt-bg-0)',
  border: '1px solid var(--lt-line-1)',
  borderRadius: 'var(--lt-r-md)',
  boxShadow: 'var(--lt-shadow-1)',
};

export function Card({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ ...cardStyle, padding: 14, ...style }}>{children}</div>;
}

/** Aufklappbare Sektion mit Kopfzeile, Chevron und Mono-Abzeichen. */
export function SectionFold({
  title, badge, defaultOpen = true, children,
}: { title: string; badge?: ReactNode; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ ...cardStyle, overflow: 'hidden' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          display: 'flex', alignItems: 'center', gap: 8, width: '100%',
          padding: '9px 11px', background: 'var(--lt-bg-1)', border: 0,
          borderBottom: open ? '1px solid var(--lt-line-1)' : 0,
          cursor: 'pointer', textAlign: 'left', color: 'var(--lt-fg-1)',
        }}
      >
        <Icon name={open ? 'chevDown' : 'chevron'} size={11} style={{ color: 'var(--lt-fg-4)' }} />
        <span style={{ flex: 1, fontSize: 12, fontWeight: 600 }}>{title}</span>
        {badge != null && <MonoBadge>{badge}</MonoBadge>}
      </button>
      {open && <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>{children}</div>}
    </div>
  );
}

// ── Schaltflächen ───────────────────────────────────────────────────────────

const buttonBase: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
  height: 34, padding: '0 14px', borderRadius: 'var(--lt-r-md)',
  fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
};

interface ButtonProps {
  children?: ReactNode;
  icon?: IconName;
  onClick?: () => void;
  disabled?: boolean;
  full?: boolean;
  kbd?: string;
  title?: string;
  type?: 'button' | 'submit';
  style?: CSSProperties;
}

export function PrimaryButton({ children, icon, onClick, disabled, full, kbd, title, style }: ButtonProps) {
  return (
    <button
      type="button" onClick={onClick} disabled={disabled} title={title}
      style={{
        ...buttonBase,
        background: disabled ? 'var(--lt-fg-4)' : 'var(--lt-primary)',
        color: 'var(--lt-on-primary)',
        border: `1px solid ${disabled ? 'var(--lt-fg-4)' : 'var(--lt-primary)'}`,
        cursor: disabled ? 'default' : 'pointer',
        width: full ? '100%' : undefined,
        ...style,
      }}
    >
      {icon && <Icon name={icon} size={13} />}
      {children}
      {kbd && <span style={{ opacity: 0.75, marginLeft: 2 }}><Kbd>{kbd}</Kbd></span>}
    </button>
  );
}

export function GhostButton({ children, icon, onClick, disabled, full, title, style }: ButtonProps) {
  return (
    <button
      type="button" onClick={onClick} disabled={disabled} title={title}
      style={{
        ...buttonBase,
        fontWeight: 500,
        background: 'var(--lt-bg-1)',
        color: disabled ? 'var(--lt-fg-4)' : 'var(--lt-fg-1)',
        border: '1px solid var(--lt-line-1)',
        cursor: disabled ? 'default' : 'pointer',
        width: full ? '100%' : undefined,
        ...style,
      }}
    >
      {icon && <Icon name={icon} size={13} />}
      {children}
    </button>
  );
}

export function IconButton({
  name, onClick, title, size = 28, active = false, disabled = false,
}: { name: IconName; onClick?: () => void; title?: string; size?: number; active?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button" onClick={onClick} title={title} aria-label={title} disabled={disabled}
      style={{
        width: size, height: size, display: 'inline-flex', alignItems: 'center',
        justifyContent: 'center', borderRadius: 'var(--lt-r-sm)',
        background: active ? 'var(--lt-primary-soft)' : 'transparent',
        border: `1px solid ${active ? 'var(--lt-primary-line)' : 'transparent'}`,
        color: disabled ? 'var(--lt-fg-4)' : active ? 'var(--lt-primary)' : 'var(--lt-fg-2)',
        cursor: disabled ? 'default' : 'pointer', flexShrink: 0,
      }}
    >
      <Icon name={name} size={Math.round(size * 0.5)} />
    </button>
  );
}

// ── Eingaben ────────────────────────────────────────────────────────────────

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--lt-fg-2)' }}>{label}</span>
      {children}
      {hint && <span style={{ fontSize: 11, color: 'var(--lt-fg-3)' }}>{hint}</span>}
    </label>
  );
}

export const inputStyle: CSSProperties = {
  height: 32, padding: '0 9px', width: '100%',
  background: 'var(--lt-bg-1)', color: 'var(--lt-fg-1)',
  border: '1px solid var(--lt-line-2)', borderRadius: 'var(--lt-r-sm)',
  fontSize: 13,
};

export function TextInput({
  value, onChange, placeholder, type = 'text',
}: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <input
      type={type} value={value} placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)} style={inputStyle}
    />
  );
}

export function Select<T extends string>({
  value, onChange, options,
}: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as T)} style={inputStyle}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** Schalter 26×14 mit 12er-Knopf, wie im Handoff beschrieben. */
export function Toggle({
  checked, onChange, label, disabled = false,
}: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label style={{
      display: 'flex', alignItems: 'center', gap: 9, cursor: disabled ? 'default' : 'pointer',
      opacity: disabled ? 0.5 : 1,
    }}>
      <button
        type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        style={{
          width: 26, height: 14, flexShrink: 0, padding: 0, borderRadius: 7,
          border: `1px solid ${checked ? 'var(--lt-primary)' : 'var(--lt-line-3)'}`,
          background: checked ? 'var(--lt-primary)' : 'var(--lt-bg-2)',
          cursor: disabled ? 'default' : 'pointer', position: 'relative',
          transition: 'background .12s ease',
        }}
      >
        <span style={{
          position: 'absolute', top: 0, left: checked ? 12 : 0, width: 12, height: 12,
          borderRadius: '50%', background: checked ? 'var(--lt-on-primary)' : 'var(--lt-bg-0)',
          boxShadow: 'var(--lt-shadow-1)', transition: 'left .12s ease',
        }} />
      </button>
      <span style={{ fontSize: 12.5, flex: 1 }}>{label}</span>
    </label>
  );
}

export function Checkbox({
  checked, onChange, label, swatch, count, disabled = false,
}: {
  checked: boolean; onChange: (v: boolean) => void; label: string;
  swatch?: string; count?: ReactNode; disabled?: boolean;
}) {
  return (
    <label style={{
      display: 'flex', alignItems: 'center', gap: 8,
      cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.45 : 1,
    }}>
      <input
        type="checkbox" checked={checked} disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        style={{ accentColor: 'var(--lt-primary)', width: 14, height: 14, flexShrink: 0 }}
      />
      {swatch && (
        <span style={{
          width: 10, height: 10, borderRadius: 2, background: swatch, flexShrink: 0,
        }} />
      )}
      <span style={{ fontSize: 12.5, flex: 1, minWidth: 0 }}>{label}</span>
      {count != null && <MonoBadge>{count}</MonoBadge>}
    </label>
  );
}

export function RangeSlider({
  value, min, max, onChange, label,
}: { value: number; min: number; max: number; onChange: (v: number) => void; label?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <input
        type="range" min={min} max={max} value={value} aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ flex: 1, accentColor: 'var(--lt-primary)' }}
      />
      <MonoBadge>{value}</MonoBadge>
    </div>
  );
}

// ── Auszeichnungen ──────────────────────────────────────────────────────────

export function MonoBadge({ children }: { children: ReactNode }) {
  return (
    <span style={{
      fontFamily: 'var(--lt-font-mono)', fontSize: 10.5, color: 'var(--lt-fg-3)',
      background: 'var(--lt-bg-2)', padding: '1px 6px', borderRadius: 'var(--lt-r-xs)',
      whiteSpace: 'nowrap', flexShrink: 0,
    }}>{children}</span>
  );
}

type Tone = 'primary' | 'info' | 'warn' | 'err' | 'neutral';

const TONES: Record<Tone, { fg: string; bg: string; line: string }> = {
  primary: { fg: 'var(--lt-g-700)', bg: 'var(--lt-primary-soft)', line: 'var(--lt-primary-line)' },
  info: { fg: 'var(--lt-info)', bg: 'var(--lt-info-soft)', line: 'var(--lt-info-line)' },
  warn: { fg: 'var(--lt-warn)', bg: 'var(--lt-warn-soft)', line: 'var(--lt-warn-line)' },
  err: { fg: 'var(--lt-err)', bg: 'var(--lt-err-soft)', line: 'var(--lt-err-line)' },
  neutral: { fg: 'var(--lt-fg-2)', bg: 'var(--lt-bg-2)', line: 'var(--lt-line-2)' },
};

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  const c = TONES[tone];
  return (
    <span style={{
      fontSize: 11, fontWeight: 500, color: c.fg, background: c.bg,
      border: `1px solid ${c.line}`, padding: '2px 7px',
      borderRadius: 'var(--lt-r-xs)', whiteSpace: 'nowrap',
    }}>{children}</span>
  );
}

export function Callout({
  children, tone = 'info', icon,
}: { children: ReactNode; tone?: Tone; icon?: IconName }) {
  const c = TONES[tone];
  return (
    <div style={{
      display: 'flex', gap: 8, alignItems: 'flex-start',
      background: c.bg, border: `1px solid ${c.line}`, color: c.fg,
      borderRadius: 'var(--lt-r-sm)', padding: '9px 11px', fontSize: 12, lineHeight: 1.45,
    }}>
      {icon && <Icon name={icon} size={13} style={{ flexShrink: 0, marginTop: 1 }} />}
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="lt-eyebrow">{children}</div>;
}

// ── Modal ───────────────────────────────────────────────────────────────────

/** Modaler Dialog. Esc und Klick auf den Hintergrund schließen.
 *
 *  Das Muster stammt aus `pdl-lt-dictconsistency/layout/DataDialog.tsx`;
 *  es steckt hier in einem eigenen Baustein, weil drei Stellen es brauchen:
 *  Datenwahl, PNG-Export und Veröffentlichen. */
export function Dialog({
  title, icon, onClose, children, width = 720,
}: { title: string; icon?: IconName; onClose: () => void; children: ReactNode; width?: number }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 200,
        background: 'rgba(8,12,10,0.42)', backdropFilter: 'blur(1.5px)',
        display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: '7%',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={title}
        style={{
          width: `min(${width}px, 92vw)`, maxHeight: '80vh',
          background: 'var(--lt-bg-2)', border: '1px solid var(--lt-line-2)',
          borderRadius: 'var(--lt-r-md)', boxShadow: 'var(--lt-shadow-pop)',
          overflow: 'hidden', display: 'flex', flexDirection: 'column',
        }}
      >
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
          background: 'var(--lt-bg-0)', borderBottom: '1px solid var(--lt-line-1)', flexShrink: 0,
        }}>
          {icon && <Icon name={icon} size={15} style={{ color: 'var(--lt-primary)' }} />}
          <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{title}</span>
          <IconButton name="x" size={24} onClick={onClose} title="Schließen" />
        </div>
        <div className="lt-scroll" style={{ padding: 16, overflowY: 'auto', flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}

/** Versteckter Datei-Eingang plus auslösende Schaltfläche. */
export function FilePicker({
  label, icon = 'upload', accept, multiple = false, directory = false, disabled = false, onPick, full,
}: {
  label: string; icon?: IconName; accept?: string; multiple?: boolean;
  directory?: boolean; disabled?: boolean; onPick: (files: File[]) => void; full?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);

  // webkitdirectory/directory sind nicht standardisiert und fehlen in den
  // JSX-Typings; sie müssen als DOM-Attribute gesetzt werden. Über eine
  // Callback-Ref statt useEffect, weil das Element erst beim Moduswechsel
  // montiert wird — ein useEffect mit [] verpasst es dann dauerhaft.
  const setRef = (el: HTMLInputElement | null) => {
    ref.current = el;
    if (el && directory) for (const attr of ['webkitdirectory', 'directory']) el.setAttribute(attr, '');
  };

  return (
    <>
      <input
        ref={setRef} type="file" accept={accept} multiple={multiple || directory}
        style={{ display: 'none' }}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';           // dieselbe Auswahl erneut zulassen
          if (files.length) onPick(files);
        }}
      />
      <GhostButton icon={icon} disabled={disabled} full={full} onClick={() => ref.current?.click()}>
        {label}
      </GhostButton>
    </>
  );
}
