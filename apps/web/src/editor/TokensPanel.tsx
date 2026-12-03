import { useState } from 'react';
import { Icon } from '../lib/icons';
import { useEditor } from '../store/editor';

export function TokensPanel() {
  const doc = useEditor((state) => state.doc);
  const setToken = useEditor((state) => state.setToken);
  const capabilities = useEditor((state) => state.capabilities);
  const [newColor, setNewColor] = useState('');
  const [tab, setTab] = useState<'colors' | 'type' | 'space'>('colors');

  if (!doc) return null;
  const tokens = doc.tokens;

  const updateColor = (key: string, value: string) => setToken(`colors.${key}`, value);
  const addColor = () => {
    const name = newColor.trim().replace(/[^a-zA-Z0-9]/g, '');
    if (!name || tokens.colors[name]) return;
    setToken('colors', { ...tokens.colors, [name]: '#4c8dff' });
    setNewColor('');
  };
  const removeColor = (key: string) => {
    const next = { ...tokens.colors };
    delete next[key];
    setToken('colors', next);
  };

  return (
    <div className="col" style={{ gap: 0, height: '100%' }}>
      <div className="panel-tabs">
        <button type="button" data-active={tab === 'colors'} onClick={() => setTab('colors')}><Icon name="palette" size={12} /> Colors</button>
        <button type="button" data-active={tab === 'type'} onClick={() => setTab('type')}><Icon name="type" size={12} /> Type</button>
        <button type="button" data-active={tab === 'space'} onClick={() => setTab('space')}><Icon name="move" size={12} /> Space</button>
      </div>
      <div className="panel-body" style={{ overflow: 'auto' }}>
        {tab === 'colors' ? (
          <>
            <div className="callout info"><Icon name="info" size={14} /><div>Use <span className="mono">$tokenName</span> in any color field to bind it to a token.</div></div>
            {Object.entries(tokens.colors).map(([key, value]) => (
              <div key={key} className="row" style={{ gap: 8 }}>
                <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#4c8dff'} onChange={(event) => updateColor(key, event.target.value)} style={{ width: 28, height: 28, border: '1px solid var(--outline-strong)', borderRadius: 7, background: 'none', padding: 0 }} aria-label={`${key} color`} />
                <span className="mono tiny grow truncate">${key}</span>
                <input className="input input-sm input-mono" style={{ width: 96 }} value={value} onChange={(event) => updateColor(key, event.target.value)} />
                <button type="button" className="icon-btn sm" title="Remove token" disabled={!capabilities.edit} onClick={() => removeColor(key)}><Icon name="x" size={11} /></button>
              </div>
            ))}
            <div className="row" style={{ gap: 6 }}>
              <input className="input input-sm" placeholder="newTokenName" value={newColor} onChange={(event) => setNewColor(event.target.value)} />
              <button type="button" className="btn btn-sm btn-outlined" disabled={!capabilities.edit} onClick={addColor}><Icon name="plus" size={12} /> Add</button>
            </div>
          </>
        ) : null}

        {tab === 'type' ? (
          <>
            {Object.entries(tokens.fonts).map(([key, value]) => (
              <div key={key} className="field">
                <label>Font · {key}</label>
                <input className="input input-sm" value={value} onChange={(event) => setToken(`fonts.${key}`, event.target.value)} />
              </div>
            ))}
            <span className="label" style={{ marginTop: 6 }}>Scale</span>
            {Object.entries(tokens.fontSizes).map(([key, value]) => (
              <div key={key} className="row" style={{ gap: 8 }}>
                <span className="mono tiny" style={{ width: 64 }}>{key}</span>
                <input className="slider" type="range" min={9} max={64} value={value} onChange={(event) => setToken(`fontSizes.${key}`, Number(event.target.value))} />
                <span className="mono tiny" style={{ width: 30, textAlign: 'right' }}>{value}</span>
              </div>
            ))}
          </>
        ) : null}

        {tab === 'space' ? (
          <>
            <span className="label">Spacing</span>
            {Object.entries(tokens.spacing).map(([key, value]) => (
              <div key={key} className="row" style={{ gap: 8 }}>
                <span className="mono tiny" style={{ width: 64 }}>{key}</span>
                <input className="slider" type="range" min={0} max={96} value={value} onChange={(event) => setToken(`spacing.${key}`, Number(event.target.value))} />
                <span className="mono tiny" style={{ width: 30, textAlign: 'right' }}>{value}</span>
              </div>
            ))}
            <span className="label" style={{ marginTop: 6 }}>Radii</span>
            {Object.entries(tokens.radii).map(([key, value]) => (
              <div key={key} className="row" style={{ gap: 8 }}>
                <span className="mono tiny" style={{ width: 64 }}>{key}</span>
                <input className="slider" type="range" min={0} max={999} value={value} onChange={(event) => setToken(`radii.${key}`, Number(event.target.value))} />
                <span className="mono tiny" style={{ width: 30, textAlign: 'right' }}>{value}</span>
              </div>
            ))}
          </>
        ) : null}
      </div>
    </div>
  );
}
