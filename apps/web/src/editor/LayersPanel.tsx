import { useMemo, useState } from 'react';
import { findNode, findNodeLocation, getActiveScreen, type NovaNode } from '@nova/core';
import { Icon } from '../lib/icons';
import { getComponentSpec } from '@nova/core';
import { useEditor } from '../store/editor';

interface RowProps {
  node: NovaNode;
  depth: number;
  selection: string[];
  onSelect: (id: string, additive: boolean) => void;
  onDrop: (sourceId: string, targetId: string, position: 'before' | 'after' | 'inside') => void;
  renaming: string | null;
  setRenaming: (id: string | null) => void;
}

function LayerRow({ node, depth, selection, onSelect, onDrop, renaming, setRenaming }: RowProps) {
  const store = useEditor();
  const [collapsed, setCollapsed] = useState(false);
  const [drop, setDrop] = useState<'before' | 'after' | 'inside' | null>(null);
  const spec = getComponentSpec(node.type);
  const selected = selection.includes(node.id);
  const hasChildren = node.children.length > 0;

  return (
    <>
      <div
        className={`layer-row ${selected ? 'selected' : ''}`}
        style={{ ['--depth' as string]: depth, opacity: node.hidden ? 0.5 : 1 }}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData('text/nova-node', node.id);
          event.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={(event) => {
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = (event.clientY - rect.top) / rect.height;
          setDrop(ratio < 0.28 ? 'before' : ratio > 0.72 ? 'after' : 'inside');
        }}
        onDragLeave={() => setDrop(null)}
        onDrop={(event) => {
          event.preventDefault();
          const sourceId = event.dataTransfer.getData('text/nova-node');
          if (sourceId && sourceId !== node.id && drop) onDrop(sourceId, node.id, drop);
          setDrop(null);
        }}
        onClick={(event) => onSelect(node.id, event.shiftKey)}
        onDoubleClick={() => setRenaming(node.id)}
        title={`${node.name} · ${node.type}`}
      >
        <span className="disclosure" onClick={(event) => { event.stopPropagation(); if (hasChildren) setCollapsed(!collapsed); }}>
          {hasChildren ? <Icon name={collapsed ? 'chevron-right' : 'chevron-down'} size={11} /> : null}
        </span>
        <span className="layer-icon"><Icon name={spec.icon} size={13} /></span>
        {renaming === node.id ? (
          <input
            autoFocus
            defaultValue={node.name}
            onClick={(event) => event.stopPropagation()}
            onBlur={(event) => { store.renameNode(node.id, event.target.value.trim() || node.name); setRenaming(null); }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
              if (event.key === 'Escape') setRenaming(null);
            }}
          />
        ) : <span className="layer-name">{node.name}</span>}
        <span className="layer-actions" onClick={(event) => event.stopPropagation()}>
          <button type="button" className="icon-btn sm" aria-label="Toggle visibility" onClick={() => store.toggleHidden(node.id)}>
            <Icon name={node.hidden ? 'eye-off' : 'eye'} size={11} />
          </button>
          <button type="button" className="icon-btn sm" aria-label="Toggle lock" onClick={() => store.toggleLock(node.id)}>
            <Icon name={node.locked ? 'lock' : 'unlock'} size={11} />
          </button>
        </span>
      </div>
      {drop ? <div className="layer-drop" style={{ marginLeft: 8 + depth * 14 }} /> : null}
      {!collapsed && [...node.children].reverse().map((child) => (
        <LayerRow key={child.id} node={child} depth={depth + 1} selection={selection} onSelect={onSelect} onDrop={onDrop} renaming={renaming} setRenaming={setRenaming} />
      ))}
    </>
  );
}

export function LayersPanel() {
  const doc = useEditor((state) => state.doc);
  const version = useEditor((state) => state.version);
  const selection = useEditor((state) => state.selection);
  const select = useEditor((state) => state.select);
  const moveNode = useEditor((state) => state.moveNode);
  const groupSelection = useEditor((state) => state.groupSelection);
  const ungroupSelection = useEditor((state) => state.ungroupSelection);
  const [renaming, setRenaming] = useState<string | null>(null);

  const screen = doc ? getActiveScreen(doc) : null;
  const nodes = useMemo(() => screen?.nodes ?? [], [screen, version]);

  if (!screen) return null;

  return (
    <div className="col" style={{ gap: 0, height: '100%' }}>
      <div className="row" style={{ padding: '6px 8px', borderBottom: '1px solid var(--outline)' }}>
        <span className="label grow">Layers · {screen.name}</span>
        <button type="button" className="icon-btn sm" title="Group selection" disabled={selection.length < 2} onClick={groupSelection}><Icon name="group" size={13} /></button>
        <button type="button" className="icon-btn sm" title="Ungroup selection" disabled={!selection.length} onClick={ungroupSelection}><Icon name="layers" size={13} /></button>
        <button type="button" className="icon-btn sm" title="Move backward" disabled={!selection.length} onClick={() => useEditor.getState().reorderSelection(-1)}><Icon name="arrow-left" size={13} /></button>
        <button type="button" className="icon-btn sm" title="Move forward" disabled={!selection.length} onClick={() => useEditor.getState().reorderSelection(1)}><Icon name="arrow-right" size={13} /></button>
      </div>
      <div className="panel-body flush" style={{ overflow: 'auto' }}>
        {nodes.length === 0 ? (
          <div className="small subtle" style={{ padding: 18, textAlign: 'center' }}>No layers yet. Add a component from the library.</div>
        ) : (
          <div className="layers">
            {[...nodes].reverse().map((node) => (
              <LayerRow
                key={node.id}
                node={node}
                depth={0}
                selection={selection}
                onSelect={(id, additive) => select([id], additive)}
                renaming={renaming}
                setRenaming={setRenaming}
                onDrop={(sourceId, targetId, position) => {
                  const target = findNode(screen.nodes, targetId);
                  const location = findNodeLocation(screen, targetId);
                  if (!target || !location) return;
                  if (position === 'inside') {
                    moveNode(sourceId, targetId, target.children.length);
                    return;
                  }
                  const parent = location.parent;
                  const siblings = parent ? parent.children : screen.nodes;
                  const index = siblings.findIndex((child) => child.id === targetId);
                  moveNode(sourceId, parent?.id ?? null, position === 'before' ? index : index + 1);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
