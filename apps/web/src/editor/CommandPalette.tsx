import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { COMPONENT_LIST } from '@nova/core';
import { Icon } from '../lib/icons';
import { useUi } from '../store/ui';
import { useEditor } from '../store/editor';

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  icon: string;
  run: () => void;
}

export function CommandPalette({ onExport, onShare }: { onExport: () => void; onShare: () => void }) {
  const open = useUi((state) => state.paletteOpen);
  const setOpen = useUi((state) => state.setPaletteOpen);
  const theme = useUi((state) => state.theme);
  const toggleTheme = useUi((state) => state.toggleTheme);
  const setShortcutsOpen = useUi((state) => state.setShortcutsOpen);
  const editor = useEditor();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      { id: 'mode-design', label: 'Go to Design mode', hint: 'Ctrl 1', icon: 'square', run: () => editor.setMode('design') },
      { id: 'mode-preview', label: 'Go to Device preview', hint: 'Ctrl 2', icon: 'smartphone', run: () => editor.setMode('preview') },
      { id: 'mode-test', label: 'Go to Interactive test', hint: 'Ctrl 3', icon: 'play', run: () => editor.setMode('test') },
      { id: 'mode-code', label: 'Go to Code view', hint: 'Ctrl 4', icon: 'code', run: () => editor.setMode('code') },
      { id: 'undo', label: 'Undo', hint: 'Ctrl Z', icon: 'undo', run: () => editor.undo() },
      { id: 'redo', label: 'Redo', hint: 'Shift Ctrl Z', icon: 'redo', run: () => editor.redo() },
      { id: 'duplicate', label: 'Duplicate selection', hint: 'Ctrl D', icon: 'copy', run: () => editor.duplicateSelection() },
      { id: 'delete', label: 'Delete selection', hint: 'Delete', icon: 'trash', run: () => editor.deleteSelection() },
      { id: 'group', label: 'Group selection', hint: 'Ctrl G', icon: 'group', run: () => editor.groupSelection() },
      { id: 'ungroup', label: 'Ungroup selection', icon: 'layers', run: () => editor.ungroupSelection() },
      { id: 'select-all', label: 'Select all', hint: 'Ctrl A', icon: 'square', run: () => editor.selectAll() },
      { id: 'save', label: 'Save now', hint: 'Ctrl S', icon: 'save', run: () => void editor.saveNow() },
      { id: 'export', label: 'Export project…', icon: 'download', run: onExport },
      { id: 'share', label: 'Share project…', icon: 'share', run: onShare },
      { id: 'theme', label: `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`, icon: 'sparkles', run: toggleTheme },
      { id: 'shortcuts', label: 'Keyboard shortcuts', icon: 'code', run: () => setShortcutsOpen(true) },
      { id: 'projects', label: 'Back to projects', icon: 'folder', run: () => navigate('/') },
    ];
    for (const spec of COMPONENT_LIST.slice(0, 24)) {
      list.push({
        id: `add-${spec.type}`,
        label: `Add ${spec.label}`,
        hint: spec.category,
        icon: spec.icon,
        run: () => editor.addComponent(spec.type),
      });
    }
    for (const screen of editor.doc?.screens ?? []) {
      list.push({
        id: `screen-${screen.id}`,
        label: `Switch to screen ${screen.name}`,
        hint: `${screen.width}×${screen.height}`,
        icon: 'smartphone',
        run: () => editor.setActiveScreen(screen.id),
      });
    }
    return list;
  }, [editor, onExport, onShare, theme, toggleTheme, setShortcutsOpen, navigate]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items.slice(0, 14);
    return items.filter((item) => item.label.toLowerCase().includes(needle)).slice(0, 20);
  }, [items, query]);

  useEffect(() => { setActive(0); }, [query]);

  if (!open) return null;

  const run = (item: PaletteItem) => {
    setOpen(false);
    item.run();
  };

  return createPortal(
    <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }} style={{ alignItems: 'flex-start' }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search commands, components, screens…"
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') { event.preventDefault(); setActive((current) => Math.min(filtered.length - 1, current + 1)); }
            if (event.key === 'ArrowUp') { event.preventDefault(); setActive((current) => Math.max(0, current - 1)); }
            if (event.key === 'Enter' && filtered[active]) { event.preventDefault(); run(filtered[active]); }
            if (event.key === 'Escape') setOpen(false);
          }}
        />
        <div className="palette-list">
          {filtered.map((item, index) => (
            <button key={item.id} type="button" className="palette-item" data-active={index === active} onMouseEnter={() => setActive(index)} onClick={() => run(item)}>
              <Icon name={item.icon} size={14} />
              <span>{item.label}</span>
              {item.hint ? <span className="hint">{item.hint}</span> : null}
            </button>
          ))}
          {filtered.length === 0 ? <div className="small subtle" style={{ padding: 16, textAlign: 'center' }}>No matches.</div> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
