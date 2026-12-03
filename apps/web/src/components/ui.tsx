import {
  createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../lib/icons';

/* ------------------------------------------------------------------ button */

type ButtonVariant = 'primary' | 'tonal' | 'outlined' | 'ghost' | 'danger' | 'default';

export function Button({
  children, variant = 'default', size = 'md', icon, trailingIcon, className = '', ...rest
}: {
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  icon?: string;
  trailingIcon?: string;
  className?: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const variantClass = variant === 'default' ? '' : `btn-${variant}`;
  const sizeClass = size === 'md' ? '' : `btn-${size}`;
  return (
    <button type="button" className={`btn ${variantClass} ${sizeClass} ${className}`.trim()} {...rest}>
      {icon ? <Icon name={icon} size={size === 'sm' ? 13 : 15} /> : null}
      {children}
      {trailingIcon ? <Icon name={trailingIcon} size={size === 'sm' ? 13 : 15} /> : null}
    </button>
  );
}

export function IconButton({
  icon, label, active, size = 'md', onClick, disabled, className = '',
}: {
  icon: string;
  label: string;
  active?: boolean;
  size?: 'sm' | 'md' | 'lg';
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  className?: string;
}) {
  const sizeClass = size === 'md' ? '' : size;
  return (
    <Tooltip label={label}>
      <button
        type="button"
        className={`icon-btn ${sizeClass} ${active ? 'active' : ''} ${className}`.trim()}
        aria-label={label}
        aria-pressed={active}
        onClick={onClick}
        disabled={disabled}
      >
        <Icon name={icon} size={size === 'sm' ? 14 : size === 'lg' ? 19 : 16} />
      </button>
    </Tooltip>
  );
}

export function Tooltip({ children, label, side = 'bottom' }: { children: ReactNode; label: string; side?: 'bottom' | 'top' | 'right' }) {
  return (
    <span className="tooltip-wrap">
      {children}
      <span className={`tooltip ${side === 'bottom' ? '' : side}`} role="tooltip">{label}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ dialog */

export function Dialog({
  open, onClose, title, description, children, footer, width = 'default', className = '',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: 'narrow' | 'default' | 'wide';
  className?: string;
}) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handler, true);
    return () => document.removeEventListener('keydown', handler, true);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={`dialog ${width === 'default' ? '' : width} ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="dialog-head">
          <div className="grow">
            <h2 id={titleId}>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <IconButton icon="x" label="Close" onClick={onClose} />
        </div>
        <div className="dialog-body">{children}</div>
        {footer ? <div className="dialog-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

/* -------------------------------------------------------------------- menu */

export interface MenuItemSpec {
  label?: string;
  icon?: string;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  section?: string;
  hint?: string;
  checked?: boolean;
}

export function MenuButton({
  trigger, items, align = 'start', width,
}: {
  trigger: (props: { onClick: (event: React.MouseEvent<HTMLButtonElement>) => void; open: boolean }) => ReactNode;
  items: MenuItemSpec[];
  align?: 'start' | 'end';
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const anchorRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggle = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setPos({ left: align === 'end' ? rect.right : rect.left, top: rect.bottom + 6 });
    setOpen((value) => !value);
  }, [align]);

  useLayoutEffect(() => {
    if (!open || !menuRef.current) return;
    const menu = menuRef.current.getBoundingClientRect();
    let left = pos.left;
    if (align === 'end') left = pos.left - menu.width;
    const top = Math.min(pos.top, window.innerHeight - menu.height - 12);
    menuRef.current.style.left = `${Math.max(8, Math.min(left, window.innerWidth - menu.width - 8))}px`;
    menuRef.current.style.top = `${Math.max(8, top)}px`;
  }, [open, pos, align]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      if (anchorRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span ref={anchorRef} className="tooltip-wrap">
      {trigger({ onClick: toggle, open })}
      {open ? createPortal(
        <div className="menu" ref={menuRef} style={{ width }} role="menu">
          {items.map((item, index) => {
            if (item.separator) return <div key={`sep-${index}`} className="menu-sep" />;
            if (item.section) return <div key={`section-${index}`} className="menu-label">{item.section}</div>;
            return (
              <button
                key={`${item.label}-${index}`}
                type="button"
                className={`menu-item ${item.danger ? 'danger' : ''}`}
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
              >
                {item.icon ? <Icon name={item.icon} size={14} /> : null}
                <span className="grow">{item.label}</span>
                {item.hint ? <span className="tiny subtle">{item.hint}</span> : null}
                {item.checked ? <Icon name="check" size={13} /> : null}
              </button>
            );
          })}
        </div>,
        document.body,
      ) : null}
    </span>
  );
}

/* ------------------------------------------------------------------ fields */

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {hint ? <div className="tiny subtle">{hint}</div> : null}
    </div>
  );
}

export function TextInput({ className = '', ...rest }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`input ${className}`.trim()} {...rest} />;
}

export function TextArea({ className = '', ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`textarea ${className}`.trim()} {...rest} />;
}

export function Select({ options, value, onChange, className = '', disabled }: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <select className={`select ${className}`.trim()} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label?: string }) {
  if (label) {
    return (
      <div className="switch-row">
        <span>{label}</span>
        <button type="button" role="switch" aria-checked={checked} className="switch" data-on={checked} onClick={() => onChange(!checked)} />
      </div>
    );
  }
  return <button type="button" role="switch" aria-checked={checked} className="switch" data-on={checked} onClick={() => onChange(!checked)} />;
}

export function Slider({ value, min = 0, max = 100, step = 1, onChange }: { value: number; min?: number; max?: number; step?: number; onChange: (value: number) => void }) {
  return (
    <input
      type="range"
      className="slider"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}

export function NumberField({ value, onChange, min, max, step = 1, suffix, className = '' }: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min ?? Number.NEGATIVE_INFINITY, parsed));
    onChange(clamped);
    setDraft(String(clamped));
  };
  return (
    <div className={`input-group ${className}`.trim()}>
      <input
        className="input input-sm input-mono"
        value={draft}
        inputMode="decimal"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit((event.target as HTMLInputElement).value);
          if (event.key === 'ArrowUp') { event.preventDefault(); commit(String(value + step)); }
          if (event.key === 'ArrowDown') { event.preventDefault(); commit(String(value - step)); }
        }}
      />
      {suffix ? <span className="suffix">{suffix}</span> : null}
    </div>
  );
}

export function ColorField({ value, onChange, allowToken = true }: { value: string; onChange: (value: string) => void; allowToken?: boolean }) {
  const resolved = useMemo(() => {
    if (value.startsWith('$') || value.startsWith('token:')) return 'transparent';
    return value;
  }, [value]);
  const colorValue = resolved.startsWith('#') && (resolved.length === 7 || resolved.length === 4) ? resolved : '#000000';
  return (
    <div className="color-field">
      <span className="color-swatch">
        <span style={{ background: value.startsWith('$') ? 'var(--primary)' : value }} />
        <input type="color" value={colorValue} onChange={(event) => onChange(event.target.value)} aria-label="Pick color" />
      </span>
      <input
        className="input input-sm input-mono"
        value={value}
        placeholder={allowToken ? '#rrggbb or $token' : '#rrggbb'}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, iconOnly }: {
  value: T;
  options: { value: T; label?: string; icon?: string; title?: string }[];
  onChange: (value: T) => void;
  iconOnly?: boolean;
}) {
  return (
    <div className={`segmented ${iconOnly ? 'icon-only' : ''}`.trim()}>
      {options.map((option) => (
        <button key={option.value} type="button" data-active={option.value === value} title={option.title ?? option.label} onClick={() => onChange(option.value)}>
          {option.icon ? <Icon name={option.icon} size={13} /> : null}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; icon?: string }[]; onChange: (value: T) => void }) {
  return (
    <div className="tabs">
      {options.map((option) => (
        <button key={option.value} type="button" data-active={option.value === value} onClick={() => onChange(option.value)}>
          {option.icon ? <Icon name={option.icon} size={13} /> : null}
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name, color, size = 'sm', online, title }: { name: string; color: string; size?: 'sm' | 'lg' | 'xl'; online?: boolean; title?: string }) {
  const initials = name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className={`avatar ${size === 'sm' ? '' : size}`.trim()} style={{ background: color }} data-online={online ? 'true' : undefined} title={title ?? name}>
      {initials}
    </span>
  );
}

export function Callout({ tone = 'info', icon, children }: { tone?: 'info' | 'warn' | 'danger'; icon?: string; children: ReactNode }) {
  return (
    <div className={`callout ${tone}`}>
      <Icon name={icon ?? (tone === 'warn' ? 'triangle' : tone === 'danger' ? 'x' : 'info')} size={15} style={{ flex: '0 0 auto', marginTop: 1 }} />
      <div>{children}</div>
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <span className="spinner" style={{ width: size, height: size }} />;
}

/* ------------------------------------------------------------------ toasts */

type ToastTone = 'info' | 'success' | 'error';
interface ToastItem { id: number; message: string; tone: ToastTone }
interface ToastApi { push: (message: string, tone?: ToastTone) => void }

const ToastContext = createContext<ToastApi>({ push: () => undefined });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const push = useCallback((message: string, tone: ToastTone = 'info') => {
    counter.current += 1;
    const id = counter.current;
    setItems((current) => [...current, { id, message, tone }]);
    setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), 3800);
  }, []);
  const value = useMemo(() => ({ push }), [push]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="toasts" aria-live="polite">
          {items.map((item) => (
            <div key={item.id} className={`toast ${item.tone}`}>
              <Icon name={item.tone === 'success' ? 'check' : item.tone === 'error' ? 'x' : 'info'} size={15} />
              <span>{item.message}</span>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}

/* --------------------------------------------------------------- misc bits */

export function EmptyState({ icon, title, description, action }: { icon: string; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="icon"><Icon name={icon} size={22} /></span>
      <h3>{title}</h3>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="progress-track">
      <div className="progress-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/* ----------------------------------------------------------------- popover */

export function Popover({
  trigger, children, align = 'end', width = 340, panelClassName = '',
}: {
  trigger: (props: { onClick: (event: React.MouseEvent<HTMLButtonElement>) => void; open: boolean }) => ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  width?: number;
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const anchorRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setPos({ left: align === 'end' ? rect.right - width : rect.left, top: rect.bottom + 8 });
    setOpen((value) => !value);
  };

  useLayoutEffect(() => {
    if (!open || !panelRef.current) return;
    const panel = panelRef.current.getBoundingClientRect();
    panelRef.current.style.left = `${Math.max(8, Math.min(pos.left, window.innerWidth - panel.width - 8))}px`;
    panelRef.current.style.top = `${Math.max(8, Math.min(pos.top, window.innerHeight - panel.height - 8))}px`;
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      if (anchorRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span ref={anchorRef} className="tooltip-wrap">
      {trigger({ onClick: toggle, open })}
      {open ? createPortal(
        <div ref={panelRef} className={`menu ${panelClassName}`.trim()} style={{ width, position: 'fixed', padding: 8 }}>
          {children}
        </div>,
        document.body,
      ) : null}
    </span>
  );
}
