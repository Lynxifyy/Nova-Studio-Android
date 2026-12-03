import { useState } from 'react';
import { getActiveScreen, renderScreenMarkup } from '@nova/core';
import { Icon } from '../lib/icons';
import { useEditor } from '../store/editor';

export function ScreensPanel() {
  const doc = useEditor((state) => state.doc);
  const version = useEditor((state) => state.version);
  const activeScreenId = useEditor((state) => state.activeScreenId);
  const setActiveScreen = useEditor((state) => state.setActiveScreen);
  const addScreen = useEditor((state) => state.addScreen);
  const duplicateScreen = useEditor((state) => state.duplicateScreen);
  const deleteScreen = useEditor((state) => state.deleteScreen);
  const renameScreen = useEditor((state) => state.renameScreen);
  const setScreenPath = useEditor((state) => state.setScreenPath);
  const [renaming, setRenaming] = useState<string | null>(null);

  if (!doc) return null;
  const active = getActiveScreen(doc);

  return (
    <div className="col" style={{ gap: 0, height: '100%' }}>
      <div className="row" style={{ padding: '6px 8px', borderBottom: '1px solid var(--outline)' }}>
        <span className="label grow">Screens · {doc.screens.length}</span>
        <button type="button" className="icon-btn sm" title="Add screen" onClick={() => addScreen()}><Icon name="plus" size={14} /></button>
      </div>
      <div className="panel-body" style={{ overflow: 'auto', gap: 8 }}>
        {doc.screens.map((screen) => {
          const isActive = screen.id === activeScreenId;
          const markup = renderScreenMarkup(screen, doc.tokens, { mode: 'editor', width: screen.width, height: screen.height });
          const scale = 46 / screen.width;
          return (
            <div
              key={screen.id}
              role="button"
              tabIndex={0}
              onClick={() => setActiveScreen(screen.id)}
              onKeyDown={(event) => { if (event.key === 'Enter') setActiveScreen(screen.id); }}
              style={{
                display: 'flex', gap: 10, alignItems: 'center', padding: 8, borderRadius: 10,
                background: isActive ? 'var(--primary-container)' : 'var(--surface-1)',
                border: `1px solid ${isActive ? 'var(--primary)' : 'var(--outline)'}`, cursor: 'pointer',
              }}
            >
              <div style={{ width: 46, height: Math.round(screen.height * scale), flex: '0 0 auto', borderRadius: 6, overflow: 'hidden', border: '1px solid var(--outline)', background: '#05070a' }}>
                <div style={{ width: screen.width, height: screen.height, transform: `scale(${scale})`, transformOrigin: 'top left', pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: markup }} />
              </div>
              <div className="col" style={{ gap: 3, minWidth: 0, flex: 1 }}>
                {renaming === screen.id ? (
                  <input
                    autoFocus
                    className="input input-sm"
                    defaultValue={screen.name}
                    onClick={(event) => event.stopPropagation()}
                    onBlur={(event) => { renameScreen(screen.id, event.target.value.trim() || screen.name); setRenaming(null); }}
                    onKeyDown={(event) => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); if (event.key === 'Escape') setRenaming(null); }}
                  />
                ) : (
                  <span className="small strong truncate" onDoubleClick={(event) => { event.stopPropagation(); setRenaming(screen.id); }}>{screen.name}</span>
                )}
                <span className="tiny subtle">{screen.width} × {screen.height}px</span>
                <div className="row" style={{ gap: 2 }} onClick={(event) => event.stopPropagation()}>
                  <button type="button" className="icon-btn sm" title="Rename" onClick={() => setRenaming(screen.id)}><Icon name="text-cursor" size={11} /></button>
                  <button type="button" className="icon-btn sm" title="Duplicate screen" onClick={() => duplicateScreen(screen.id)}><Icon name="copy" size={11} /></button>
                  <button type="button" className="icon-btn sm" title="Delete screen" disabled={doc.screens.length <= 1} onClick={() => deleteScreen(screen.id)}><Icon name="trash" size={11} /></button>
                </div>
              </div>
            </div>
          );
        })}

        <div className="col" style={{ gap: 8, paddingTop: 6 }}>
          <span className="label">Screen background</span>
          <input
            className="input input-sm input-mono"
            value={active.background}
            onChange={(event) => setScreenPath('background', event.target.value)}
            placeholder="#0b0d11 or linear-gradient(…)"
          />
          <div className="row" style={{ gap: 6 }}>
            {['#0b0d11', '#101827', '#111111', '#1b1f2a', 'linear-gradient(160deg,#0a0d13,#0d1420)'].map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Set background ${color}`}
                onClick={() => setScreenPath('background', color)}
                style={{ width: 24, height: 24, borderRadius: 7, border: '1px solid var(--outline-strong)', background: color }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
