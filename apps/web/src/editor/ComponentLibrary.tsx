import { useMemo, useState } from 'react';
import { COMPONENT_LIST, componentCategories, type ComponentCategory } from '@nova/core';
import { Icon } from '../lib/icons';
import { useEditor } from '../store/editor';

export function ComponentLibrary() {
  const addComponent = useEditor((state) => state.addComponent);
  const capabilities = useEditor((state) => state.capabilities);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ComponentCategory | 'All'>('All');

  const categories = useMemo(() => componentCategories(), []);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return COMPONENT_LIST.filter((spec) => {
      if (category !== 'All' && spec.category !== category) return false;
      if (!needle) return true;
      return spec.label.toLowerCase().includes(needle) || spec.description.toLowerCase().includes(needle) || spec.type.toLowerCase().includes(needle);
    });
  }, [query, category]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const spec of filtered) {
      const list = map.get(spec.category) ?? [];
      list.push(spec);
      map.set(spec.category, list);
    }
    return [...map.entries()];
  }, [filtered]);

  return (
    <div className="col" style={{ gap: 0, height: '100%' }}>
      <div style={{ padding: 8, borderBottom: '1px solid var(--outline)' }}>
        <div className="search-box" style={{ minWidth: 0, height: 32 }}>
          <Icon name="search" size={13} style={{ color: 'var(--text-3)' }} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${COMPONENT_LIST.length} components…`} />
        </div>
        <div className="pill-list" style={{ marginTop: 8 }}>
          <button type="button" className="pill" data-active={category === 'All'} onClick={() => setCategory('All')}>All</button>
          {categories.map((name) => (
            <button key={name} type="button" className="pill" data-active={category === name} onClick={() => setCategory(name)}>{name}</button>
          ))}
        </div>
      </div>
      <div className="panel-body flush" style={{ overflow: 'auto' }}>
        {!capabilities.edit ? <div className="callout info" style={{ margin: 8 }}><Icon name="lock" size={14} /> Your role is read-only.</div> : null}
        {grouped.map(([name, specs]) => (
          <div key={name}>
            <div className="label" style={{ padding: '10px 12px 6px' }}>{name} <span className="subtle">· {specs.length}</span></div>
            <div className="components-grid">
              {specs.map((spec) => (
                <button
                  key={spec.type}
                  type="button"
                  className="component-tile"
                  draggable={capabilities.edit}
                  title={spec.description}
                  onClick={() => addComponent(spec.type)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/nova-component', spec.type);
                    event.dataTransfer.effectAllowed = 'copy';
                  }}
                >
                  <span className="tile-icon"><Icon name={spec.icon} size={15} /></span>
                  <span className="tile-label">{spec.label}</span>
                  <span className="tile-desc">{spec.description}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
        {filtered.length === 0 ? <div className="small subtle" style={{ padding: 20, textAlign: 'center' }}>No components match “{query}”.</div> : null}
      </div>
    </div>
  );
}
