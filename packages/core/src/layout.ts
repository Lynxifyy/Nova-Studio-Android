import type { NovaNode, Rect, Screen, StyleProps, TextProps, LayoutProps, DesignTokens } from './types.js';
import { findNode } from './doc.js';

export interface LayoutResult {
  rects: Map<string, Rect>;
  resolved: Map<string, NovaNode>;
  parents: Map<string, string | null>;
  /** Nodes in paint order (parents before children). */
  order: string[];
}

export function resolveToken(value: string | undefined, tokens: DesignTokens): string {
  if (!value) return 'transparent';
  if (value.startsWith('$')) {
    const key = value.slice(1);
    return tokens.colors[key] ?? value;
  }
  if (value.startsWith('token:')) {
    const key = value.slice(6);
    return tokens.colors[key] ?? value;
  }
  return value;
}

export function resolveColor(value: string | undefined, tokens: DesignTokens): string {
  const resolved = resolveToken(value, tokens);
  if (resolved.startsWith('$')) return tokens.colors[resolved.slice(1)] ?? resolved;
  return resolved;
}

function mergeDeep<T extends object>(base: T, patch: Partial<T> | undefined): T {
  if (!patch) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    const current = out[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && current && typeof current === 'object' && !Array.isArray(current)) {
      out[k] = mergeDeep(current as object, v as object);
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

/** Apply the highest matching breakpoint overrides to a node. */
export function resolveNodeForWidth(node: NovaNode, screen: Screen, width: number): NovaNode {
  const matching = screen.breakpoints
    .filter((bp) => width >= bp.minWidth)
    .sort((a, b) => b.minWidth - a.minWidth)[0];
  if (!matching) return node;
  const override = matching.overrides[node.id];
  if (!override) return node;
  const resolved: NovaNode = {
    ...node,
    frame: { ...node.frame, ...(override.frame ?? {}) },
    style: mergeDeep<StyleProps>(node.style, override.style),
    text: node.text ? mergeDeep<TextProps>(node.text, override.text) : node.text,
    layout: mergeDeep<LayoutProps>(node.layout, override.layout),
    hidden: override.hidden ?? node.hidden,
  };
  return resolved;
}

function adjustForConstraints(
  child: NovaNode, rect: Rect, designParent: { width: number; height: number }, actualParent: { width: number; height: number },
): Rect {
  const out = { ...rect };
  const dx = actualParent.width - designParent.width;
  const dy = actualParent.height - designParent.height;
  switch (child.constraints.horizontal) {
    case 'right':
      out.x += dx;
      break;
    case 'center':
      out.x += dx / 2;
      break;
    case 'scale': {
      if (designParent.width > 0) {
        const factor = actualParent.width / designParent.width;
        out.x *= factor;
        out.width *= factor;
      }
      break;
    }
    case 'leftRight':
      out.width = Math.max(1, out.width + dx);
      break;
    default:
      break;
  }
  switch (child.constraints.vertical) {
    case 'bottom':
      out.y += dy;
      break;
    case 'center':
      out.y += dy / 2;
      break;
    case 'scale': {
      if (designParent.height > 0) {
        const factor = actualParent.height / designParent.height;
        out.y *= factor;
        out.height *= factor;
      }
      break;
    }
    case 'topBottom':
      out.height = Math.max(1, out.height + dy);
      break;
    default:
      break;
  }
  return out;
}

interface LayoutContext {
  rects: Map<string, Rect>;
  resolved: Map<string, NovaNode>;
  parents: Map<string, string | null>;
  order: string[];
  screen: Screen;
  width: number;
}

function layoutChildren(
  ctx: LayoutContext,
  parent: NovaNode | null,
  children: NovaNode[],
  content: Rect,
  designSize: { width: number; height: number },
  origin: { x: number; y: number },
): void {
  const mode = parent?.layout.mode ?? 'absolute';
  const gap = parent?.layout.gap ?? 0;
  const rowGap = parent?.layout.rowGap ?? gap;
  const justify = parent?.layout.justify ?? 'start';
  const align = parent?.layout.align ?? 'start';

  const visible = children.filter((c) => !c.hidden);

  const place = (child: NovaNode, rect: Rect) => {
    const absolute: Rect = { x: origin.x + rect.x, y: origin.y + rect.y, width: rect.width, height: rect.height };
    ctx.rects.set(child.id, absolute);
    ctx.parents.set(child.id, parent?.id ?? null);
    ctx.order.push(child.id);
    layoutNodeChildren(ctx, child, absolute);
  };

  if (mode === 'row' || mode === 'column') {
    const isRow = mode === 'row';
    const mainSize = isRow ? content.width : content.height;
    const crossSize = isRow ? content.height : content.width;
    const sizes = visible.map((c) => (isRow ? c.frame.width : c.frame.height));
    const total = sizes.reduce((a, b) => a + b, 0) + gap * Math.max(0, visible.length - 1);
    let free = Math.max(0, mainSize - total);
    let cursor = 0;
    let between = gap;
    let leading = 0;
    if (justify === 'center') leading = free / 2;
    else if (justify === 'end') leading = free;
    else if (justify === 'spaceBetween') between = visible.length > 1 ? gap + free / (visible.length - 1) : gap;
    else if (justify === 'spaceAround') {
      const unit = visible.length > 0 ? free / visible.length : 0;
      leading = unit / 2;
      between = gap + unit;
    } else if (justify === 'spaceEvenly') {
      const unit = visible.length > 0 ? free / (visible.length + 1) : 0;
      leading = unit;
      between = gap + unit;
    }
    cursor = leading + (isRow ? content.x : content.y);
    const crossBase = isRow ? content.y : content.x;
    for (let i = 0; i < visible.length; i++) {
      const child = visible[i];
      let w = child.frame.width;
      let h = child.frame.height;
      let cross = 0;
      if (align === 'stretch') {
        if (isRow) h = crossSize;
        else w = crossSize;
      } else if (align === 'center') {
        cross = (crossSize - (isRow ? h : w)) / 2;
      } else if (align === 'end') {
        cross = crossSize - (isRow ? h : w);
      }
      const x = isRow ? cursor : crossBase + cross;
      const y = isRow ? crossBase + cross : cursor;
      place(child, { x, y, width: w, height: h });
      cursor += (isRow ? w : h) + between;
    }
    return;
  }

  if (mode === 'grid') {
    const columns = Math.max(1, Math.floor(parent?.layout.columns ?? 2));
    const cellW = (content.width - gap * (columns - 1)) / columns;
    const rowHeights: number[] = [];
    for (let i = 0; i < visible.length; i++) {
      const row = Math.floor(i / columns);
      rowHeights[row] = Math.max(rowHeights[row] ?? 0, visible[i].frame.height);
    }
    const rowOffsets: number[] = [];
    let cursorY = content.y;
    for (let row = 0; row < rowHeights.length; row++) {
      rowOffsets[row] = cursorY;
      cursorY += rowHeights[row] + rowGap;
    }
    for (let i = 0; i < visible.length; i++) {
      const child = visible[i];
      const col = i % columns;
      const row = Math.floor(i / columns);
      place(child, {
        x: content.x + col * (cellW + gap),
        y: rowOffsets[row],
        width: cellW,
        height: rowHeights[row],
      });
    }
    return;
  }

  // absolute
  for (const child of visible) {
    const base = { ...child.frame };
    const adjusted = adjustForConstraints(child, base, designSize, { width: content.width, height: content.height });
    place(child, adjusted);
  }
}

function layoutNodeChildren(ctx: LayoutContext, node: NovaNode, absolute: Rect): void {
  const pad = node.layout.padding ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const content: Rect = {
    x: pad.left,
    y: pad.top,
    width: Math.max(1, absolute.width - pad.left - pad.right),
    height: Math.max(1, absolute.height - pad.top - pad.bottom),
  };
  // Design size for constraint math is the node's declared frame (post-breakpoint),
  // because children were authored against that size.
  layoutChildren(ctx, node, node.children, content, { width: node.frame.width, height: node.frame.height }, { x: absolute.x, y: absolute.y });
}

export interface LayoutOptions {
  /** Viewport width override (device preview). */
  width?: number;
  height?: number;
}

export function computeLayout(screen: Screen, options: LayoutOptions = {}): LayoutResult {
  const width = options.width ?? screen.width;
  const height = options.height ?? screen.height;
  const ctx: LayoutContext = {
    rects: new Map(),
    resolved: new Map(),
    parents: new Map(),
    order: [],
    screen,
    width,
  };
  // Resolve breakpoints for the whole tree first.
  const resolveTree = (nodes: NovaNode[]): NovaNode[] => nodes.map((n) => {
    const resolved = resolveNodeForWidth(n, screen, width);
    const r = { ...resolved, children: resolveTree(n.children) };
    ctx.resolved.set(r.id, r);
    return r;
  });
  const roots = resolveTree(screen.nodes);
  layoutChildren(ctx, null, roots, { x: 0, y: 0, width, height }, { width: screen.width, height: screen.height }, { x: 0, y: 0 });
  return { rects: ctx.rects, resolved: ctx.resolved, parents: ctx.parents, order: ctx.order };
}

/** Hit-test in screen space, returning the deepest visible node. */
export function hitTest(result: LayoutResult, x: number, y: number, opts: { ignoreLocked?: boolean } = {}): NovaNode | null {
  let best: NovaNode | null = null;
  for (const id of result.order) {
    const rect = result.rects.get(id);
    const node = result.resolved.get(id);
    if (!rect || !node || node.hidden) continue;
    if (opts.ignoreLocked && node.locked) continue;
    if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) {
      if (!best || isDescendant(result, id, best.id)) best = node;
    }
  }
  return best;
}

function isDescendant(result: LayoutResult, candidateId: string, ancestorId: string): boolean {
  let cursor = result.parents.get(candidateId) ?? null;
  while (cursor) {
    if (cursor === ancestorId) return true;
    cursor = result.parents.get(cursor) ?? null;
  }
  return false;
}

export function rectFor(result: LayoutResult, nodeId: string): Rect | null {
  return result.rects.get(nodeId) ?? null;
}

export function nodeById(screen: Screen, id: string): NovaNode | null {
  return findNode(screen.nodes, id);
}

/** Bounding box of several nodes, in screen space. */
export function selectionBounds(result: LayoutResult, ids: string[]): Rect | null {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const id of ids) {
    const r = result.rects.get(id);
    if (!r) continue;
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
