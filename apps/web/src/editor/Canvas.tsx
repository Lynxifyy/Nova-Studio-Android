import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeLayout, draftSet, findNode, getActiveScreen, hitTest, renderScreenMarkup, selectionBounds,
  type NovaNode, type Rect,
} from '@nova/core';
import { useEditor } from '../store/editor';
import { useAuth } from '../store/auth';
import { Icon } from '../lib/icons';
import { IconButton, Tooltip } from '../components/ui';
import { assetUrl } from '../lib/api';

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

interface DragState {
  mode: 'move' | 'resize' | 'marquee' | 'pan';
  handle?: Handle;
  startX: number;
  startY: number;
  origin: { x: number; y: number };
  ids: string[];
  startRects: Record<string, Rect>;
  elements: HTMLElement[];
  moved: boolean;
  nodeId?: string;
  parentOffset?: { x: number; y: number };
}

export function Canvas() {
  const doc = useEditor((state) => state.doc);
  const version = useEditor((state) => state.version);
  const selection = useEditor((state) => state.selection);
  const zoom = useEditor((state) => state.zoom);
  const pan = useEditor((state) => state.pan);
  const presence = useEditor((state) => state.presence);
  const me = useAuth((state) => state.user);
  const assets = useEditor((state) => state.assets);
  const projectId = useEditor((state) => state.projectId);
  const capabilities = useEditor((state) => state.capabilities);
  const select = useEditor((state) => state.select);
  const setZoom = useEditor((state) => state.setZoom);
  const setPan = useEditor((state) => state.setPan);
  const dispatch = useEditor((state) => state.dispatch);
  const sendCursor = useEditor((state) => state.sendCursor);

  const wrapRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [resizePreview, setResizePreview] = useState<Rect | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);

  const screen = doc ? getActiveScreen(doc) : null;
  const layout = useMemo(() => (screen ? computeLayout(screen) : null), [screen, version]);
  const assetMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (projectId) for (const asset of assets) map[`asset:${asset.id}`] = assetUrl(projectId, asset.id);
    return map;
  }, [assets, projectId]);

  const markup = useMemo(() => {
    if (!screen || !doc) return '';
    let html = renderScreenMarkup(screen, doc.tokens, { mode: 'editor', width: screen.width, height: screen.height });
    for (const [key, url] of Object.entries(assetMap)) html = html.split(key).join(url);
    return html;
  }, [screen, doc, version, assetMap]);

  const selectionRect = useMemo(() => (layout ? selectionBounds(layout, selection) : null), [layout, selection]);
  const single = selection.length === 1 ? selection[0] : null;
  const singleNode = single && screen ? findNode(screen.nodes, single) : null;
  const singleParent = single && layout ? layout.parents.get(single) : null;
  const parentNode = singleParent && screen ? findNode(screen.nodes, singleParent) : null;
  const resizable = Boolean(singleNode && (!parentNode || parentNode.layout.mode === 'absolute') && !singleNode.locked);

  useEffect(() => {
    const down = (event: KeyboardEvent) => { if (event.code === 'Space' && !event.repeat) setSpaceDown(true); };
    const up = (event: KeyboardEvent) => { if (event.code === 'Space') setSpaceDown(false); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const fit = useCallback(() => {
    if (!screen || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const next = Math.min(1.2, (rect.width - 120) / screen.width, (rect.height - 120) / screen.height);
    setZoom(Math.max(0.15, Math.round(next * 100) / 100));
    setPan({ x: 0, y: 0 });
  }, [screen, setZoom, setPan]);

  useEffect(() => {
    const timer = setTimeout(fit, 60);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen?.id]);

  const toScreenPoint = (clientX: number, clientY: number) => {
    const rect = screenRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: (clientX - rect.left) / zoom, y: (clientY - rect.top) / zoom };
  };

  const candidates = useMemo(() => {
    if (!screen || !layout) return { v: [] as number[], h: [] as number[] };
    const v = [0, screen.width / 2, screen.width];
    const h = [0, screen.height / 2, screen.height];
    for (const [id, rect] of layout.rects) {
      if (selection.includes(id)) continue;
      v.push(rect.x, rect.x + rect.width / 2, rect.x + rect.width);
      h.push(rect.y, rect.y + rect.height / 2, rect.y + rect.height);
    }
    return { v: [...new Set(v.map((n) => Math.round(n * 10) / 10))], h: [...new Set(h.map((n) => Math.round(n * 10) / 10))] };
  }, [layout, selection, screen]);

  const snapValue = (edges: number[], lines: number[], threshold: number): { delta: number; line: number } | null => {
    let best: { delta: number; line: number; distance: number } | null = null;
    for (const edge of edges) {
      for (const line of lines) {
        const distance = Math.abs(line - edge);
        if (distance <= threshold && (!best || distance < best.distance)) best = { delta: line - edge, line, distance };
      }
    }
    return best ? { delta: best.delta, line: best.line } : null;
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button === 1 || spaceDown) {
      dragRef.current = { mode: 'pan', startX: event.clientX, startY: event.clientY, origin: { ...pan }, ids: [], startRects: {}, elements: [], moved: false };
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    if (event.button !== 0 || !layout || !screen) return;
    const point = toScreenPoint(event.clientX, event.clientY);
    const handle = (event.target as HTMLElement).getAttribute('data-h') as Handle | null;
    if (handle && singleNode && single && selectionRect) {
      const parentRect = singleParent ? layout.rects.get(singleParent) : null;
      dragRef.current = {
        mode: 'resize', handle, startX: event.clientX, startY: event.clientY,
        origin: { x: 0, y: 0 }, ids: [single], startRects: { [single]: { ...selectionRect } }, elements: [],
        moved: false, nodeId: single, parentOffset: parentRect ? { x: parentRect.x, y: parentRect.y } : { x: 0, y: 0 },
      };
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      return;
    }
    const hit = hitTest(layout, point.x, point.y, { ignoreLocked: false });
    if (!hit) {
      dragRef.current = { mode: 'marquee', startX: event.clientX, startY: event.clientY, origin: point, ids: [], startRects: {}, elements: [], moved: false };
      setMarquee({ x: point.x, y: point.y, width: 0, height: 0 });
      if (!event.shiftKey) select([]);
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      return;
    }
    const additive = event.shiftKey;
    const alreadySelected = selection.includes(hit.id);
    if (!alreadySelected) select(additive ? [...selection, hit.id] : [hit.id], false);
    else if (additive) select([hit.id], true);
    if (hit.locked) return;
    const ids = additive ? [...new Set([...selection, hit.id])] : alreadySelected ? selection : [hit.id];
    const startRects: Record<string, Rect> = {};
    for (const id of ids) {
      const rect = layout.rects.get(id);
      if (rect) startRects[id] = { ...rect };
    }
    const elements = ids
      .map((id) => screenRef.current?.querySelector<HTMLElement>(`[data-id="${id}"]`))
      .filter((el): el is HTMLElement => Boolean(el));
    dragRef.current = {
      mode: 'move', startX: event.clientX, startY: event.clientY, origin: point, ids, startRects, elements, moved: false,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const point = toScreenPoint(event.clientX, event.clientY);
    sendCursor(Math.round(point.x), Math.round(point.y));
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.mode === 'pan') {
      setPan({ x: drag.origin.x + (event.clientX - drag.startX), y: drag.origin.y + (event.clientY - drag.startY) });
      return;
    }
    if (drag.mode === 'marquee' && layout) {
      const rect: Rect = {
        x: Math.min(drag.origin.x, point.x),
        y: Math.min(drag.origin.y, point.y),
        width: Math.abs(point.x - drag.origin.x),
        height: Math.abs(point.y - drag.origin.y),
      };
      drag.moved = rect.width > 2 || rect.height > 2;
      setMarquee(rect);
      return;
    }
    if (drag.mode === 'move') {
      let dx = (event.clientX - drag.startX) / zoom;
      let dy = (event.clientY - drag.startY) / zoom;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) drag.moved = true;
      const bounds = selectionBounds(layout!, drag.ids);
      if (bounds) {
        const threshold = 6 / zoom;
        const vSnap = snapValue([bounds.x + dx, bounds.x + bounds.width / 2 + dx, bounds.x + bounds.width + dx], candidates.v, threshold);
        const hSnap = snapValue([bounds.y + dy, bounds.y + bounds.height / 2 + dy, bounds.y + bounds.height + dy], candidates.h, threshold);
        if (vSnap) dx += vSnap.delta;
        if (hSnap) dy += hSnap.delta;
        setGuides({ v: vSnap ? [vSnap.line] : [], h: hSnap ? [hSnap.line] : [] });
      }
      if (event.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      for (const element of drag.elements) {
        element.style.transform = `translate(${dx}px, ${dy}px)`;
      }
      (drag as DragState & { dx?: number; dy?: number }).dx = dx;
      (drag as DragState & { dx?: number; dy?: number }).dy = dy;
      return;
    }
    if (drag.mode === 'resize' && drag.handle && drag.nodeId) {
      const start = drag.startRects[drag.nodeId];
      const dx = (event.clientX - drag.startX) / zoom;
      const dy = (event.clientY - drag.startY) / zoom;
      let { x, y, width, height } = start;
      if (drag.handle.includes('e')) width = Math.max(4, start.width + dx);
      if (drag.handle.includes('s')) height = Math.max(4, start.height + dy);
      if (drag.handle.includes('w')) {
        width = Math.max(4, start.width - dx);
        x = start.x + (start.width - width);
      }
      if (drag.handle.includes('n')) {
        height = Math.max(4, start.height - dy);
        y = start.y + (start.height - height);
      }
      const threshold = 6 / zoom;
      const vSnap = snapValue([x, x + width], candidates.v, threshold);
      const hSnap = snapValue([y, y + height], candidates.h, threshold);
      if (vSnap) {
        if (drag.handle.includes('w')) { x += vSnap.delta; width -= vSnap.delta; }
        else width += vSnap.delta;
        setGuides({ v: [vSnap.line], h: hSnap ? [hSnap.line] : [] });
      } else if (hSnap) {
        setGuides({ v: [], h: [hSnap.line] });
      } else {
        setGuides({ v: [], h: [] });
      }
      drag.moved = true;
      setResizePreview({ x, y, width: Math.max(4, width), height: Math.max(4, height) });
    }
  };

  const onPointerUp = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setGuides({ v: [], h: [] });
    setMarquee(null);
    setResizePreview(null);
    if (!drag) return;
    for (const element of drag.elements) element.style.transform = '';
    if (drag.mode === 'marquee' && layout && drag.moved) {
      const point = toScreenPoint(event.clientX, event.clientY);
      const rect: Rect = {
        x: Math.min(drag.origin.x, point.x), y: Math.min(drag.origin.y, point.y),
        width: Math.abs(point.x - drag.origin.x), height: Math.abs(point.y - drag.origin.y),
      };
      const ids = [...layout.rects.entries()]
        .filter(([, r]) => r.x < rect.x + rect.width && r.x + r.width > rect.x && r.y < rect.y + rect.height && r.y + r.height > rect.y)
        .map(([id]) => id);
      const roots = ids.filter((id) => {
        let cursor = layout.parents.get(id) ?? null;
        while (cursor) {
          if (ids.includes(cursor)) return false;
          cursor = layout.parents.get(cursor) ?? null;
        }
        return true;
      });
      select(event.shiftKey ? [...new Set([...selection, ...roots])] : roots);
      return;
    }
    if (drag.mode === 'move' && drag.moved && screen) {
      const dx = Math.round((drag as DragState & { dx?: number }).dx ?? 0);
      const dy = Math.round((drag as DragState & { dy?: number }).dy ?? 0);
      if (dx === 0 && dy === 0) return;
      const drafts = drag.ids
        .map((id) => {
          const node = findNode(screen.nodes, id);
          if (!node || node.locked) return null;
          return draftSet(id, 'frame', { ...node.frame, x: Math.round(node.frame.x + dx), y: Math.round(node.frame.y + dy) });
        })
        .filter((draft): draft is NonNullable<typeof draft> => Boolean(draft));
      if (drafts.length) dispatch(draftLabel(drafts.length, 'Move'), drafts);
      return;
    }
    if (drag.mode === 'resize' && drag.moved && drag.nodeId && screen && resizePreview) {
      const node = findNode(screen.nodes, drag.nodeId);
      if (!node) return;
      const offset = drag.parentOffset ?? { x: 0, y: 0 };
      dispatch('Resize', [draftSet(drag.nodeId, 'frame', {
        x: Math.round(resizePreview.x - offset.x),
        y: Math.round(resizePreview.y - offset.y),
        width: Math.round(resizePreview.width),
        height: Math.round(resizePreview.height),
      })]);
    }
  };

  const remoteSelection = presence.filter((user) => user.userId !== me?.id).flatMap((user) =>
    user.selection.map((id) => ({ user, rect: layout?.rects.get(id) })).filter((entry): entry is { user: typeof presence[number]; rect: Rect } => Boolean(entry.rect)),
  );

  if (!doc || !screen || !layout) {
    return <div className="canvas-wrap"><div className="canvas-grid" /><div className="center grow small subtle">Loading canvas…</div></div>;
  }

  return (
    <div
      className="canvas-wrap"
      ref={wrapRef}
      onWheel={(event) => {
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault();
          setZoom(zoom * (event.deltaY > 0 ? 0.92 : 1.08));
        } else {
          setPan({ x: pan.x - event.deltaX, y: pan.y - event.deltaY });
        }
      }}
    >
      <div className="canvas-grid" />
      <div className="canvas-banner">
        <Icon name="sparkles" size={13} style={{ color: 'var(--neon)' }} />
        Editing <span className="strong">{screen.name}</span> · {screen.width}×{screen.height}px
        {!capabilities.edit ? <span className="chip warning">Read only</span> : null}
      </div>
      <div className="canvas-stage" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
        <div className="device-frame editing" style={{ padding: 0 }}>
          <div className="canvas-screen" style={{ width: screen.width, height: screen.height }} ref={screenRef}>
            <div data-mode="editor" style={{ width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: markup }} />
          </div>
          <div
            ref={overlayRef}
            className="canvas-hit-layer"
            style={{ cursor: spaceDown ? 'grab' : 'default', touchAction: 'none' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {selectionRect ? (
              <div
                className="sel-box"
                style={{
                  left: resizePreview ? resizePreview.x : selectionRect.x,
                  top: resizePreview ? resizePreview.y : selectionRect.y,
                  width: resizePreview ? resizePreview.width : selectionRect.width,
                  height: resizePreview ? resizePreview.height : selectionRect.height,
                }}
              >
                {singleNode ? <span className="sel-label">{singleNode.name}</span> : <span className="sel-label">{selection.length} selected</span>}
                {resizable && !resizePreview ? HANDLES.map((handle) => (
                  <span key={handle} className="handle" data-h={handle} style={{ pointerEvents: 'auto' }} />
                )) : null}
              </div>
            ) : null}
            {remoteSelection.map(({ user, rect }) => (
              <div key={`${user.userId}-${rect.x}-${rect.y}`} className="sel-box remote" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
                <span className="sel-label" style={{ background: user.color }}>{user.name}</span>
              </div>
            ))}
            {guides.v.map((x) => <div key={`v${x}`} className="guide v" style={{ left: x, top: 0, height: screen.height }} />)}
            {guides.h.map((y) => <div key={`h${y}`} className="guide h" style={{ top: y, left: 0, width: screen.width }} />)}
            {marquee ? <div className="marquee" style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }} /> : null}
            {presence.filter((user) => user.cursor).map((user) => (
              <div key={`cursor-${user.userId}`} className="remote-cursor" style={{ left: user.cursor!.x, top: user.cursor!.y }}>
                <span className="cursor-dot" style={{ background: user.color }} />
                <span className="cursor-name" style={{ background: user.color }}>{user.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {screen.nodes.length === 0 ? (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <div className="empty-state" style={{ background: 'rgba(10,13,18,0.8)', pointerEvents: 'auto' }}>
            <span className="icon"><Icon name="layers" size={20} /></span>
            <h3>This screen is empty</h3>
            <p>Pick a component from the library on the left, or drag one onto the canvas.</p>
          </div>
        </div>
      ) : null}

      <div className="canvas-hud">
        <Tooltip label="Zoom out" side="top"><button type="button" className="icon-btn sm" onClick={() => setZoom(zoom - 0.1)}><Icon name="zoom-out" size={13} /></button></Tooltip>
        <span className="zoom-val">{Math.round(zoom * 100)}%</span>
        <Tooltip label="Zoom in" side="top"><button type="button" className="icon-btn sm" onClick={() => setZoom(zoom + 0.1)}><Icon name="zoom-in" size={13} /></button></Tooltip>
        <span className="toolbar-sep" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={fit}><Icon name="move" size={12} /> Fit</button>
      </div>
      <div className="canvas-tools">
        <Tooltip label="Select all" side="top"><button type="button" className="icon-btn sm" onClick={() => useEditor.getState().selectAll()}><Icon name="group" size={14} /></button></Tooltip>
        <Tooltip label="Delete selection" side="top"><button type="button" className="icon-btn sm" onClick={() => useEditor.getState().deleteSelection()} disabled={!selection.length}><Icon name="trash" size={14} /></button></Tooltip>
        <Tooltip label="Duplicate" side="top"><button type="button" className="icon-btn sm" onClick={() => useEditor.getState().duplicateSelection()} disabled={!selection.length}><Icon name="copy" size={14} /></button></Tooltip>
        <Tooltip label="Group" side="top"><button type="button" className="icon-btn sm" onClick={() => useEditor.getState().groupSelection()} disabled={selection.length < 2}><Icon name="layers" size={14} /></button></Tooltip>
        <span className="toolbar-sep" />
        <Tooltip label="Open inspector" side="top"><span className="row tiny subtle" style={{ padding: '0 4px' }}>{selection.length ? `${selection.length} selected` : 'Nothing selected'}</span></Tooltip>
      </div>
    </div>
  );
}

function draftLabel(count: number, verb: string): string {
  return count > 1 ? `${verb} ${count} elements` : verb;
}
