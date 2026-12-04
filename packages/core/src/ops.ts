import type {
  AssetRef, Clock, NovaDocument, NovaNode, ReusableComponent, Rect, Screen,
} from './types.js';
import { findNode, findNodeLocation } from './doc.js';
import { computeLayout, type LayoutResult } from './layout.js';
import { orderBetween } from './order.js';
import { compareClock } from './clock.js';

export type Op =
  | { k: 'node.add'; id: string; screenId: string; parentId: string | null; node: NovaNode; clock: Clock }
  | { k: 'node.del'; id: string; clock: Clock }
  | { k: 'node.move'; id: string; screenId: string; parentId: string | null; order: string; clock: Clock }
  | { k: 'node.set'; id: string; path: string; value: unknown; clock: Clock }
  | { k: 'screen.add'; screen: Screen; clock: Clock }
  | { k: 'screen.del'; id: string; clock: Clock }
  | { k: 'screen.set'; id: string; path: string; value: unknown; clock: Clock }
  | { k: 'doc.set'; path: string; value: unknown; clock: Clock }
  | { k: 'doc.replace'; doc: NovaDocument; clock: Clock }
  | { k: 'asset.add'; asset: AssetRef; clock: Clock }
  | { k: 'asset.del'; id: string; clock: Clock }
  | { k: 'component.add'; component: ReusableComponent; clock: Clock }
  | { k: 'component.del'; id: string; clock: Clock };

export type OpDraft =
  | Omit<Extract<Op, { k: 'node.add' }>, 'clock'>
  | Omit<Extract<Op, { k: 'node.del' }>, 'clock'>
  | Omit<Extract<Op, { k: 'node.move' }>, 'clock'>
  | Omit<Extract<Op, { k: 'node.set' }>, 'clock'>
  | Omit<Extract<Op, { k: 'screen.add' }>, 'clock'>
  | Omit<Extract<Op, { k: 'screen.del' }>, 'clock'>
  | Omit<Extract<Op, { k: 'screen.set' }>, 'clock'>
  | Omit<Extract<Op, { k: 'doc.set' }>, 'clock'>
  | Omit<Extract<Op, { k: 'doc.replace' }>, 'clock'>
  | Omit<Extract<Op, { k: 'asset.add' }>, 'clock'>
  | Omit<Extract<Op, { k: 'asset.del' }>, 'clock'>
  | Omit<Extract<Op, { k: 'component.add' }>, 'clock'>
  | Omit<Extract<Op, { k: 'component.del' }>, 'clock'>;

export interface DocState {
  doc: NovaDocument;
  /** Last-writer-wins clock per logical field. */
  clocks: Record<string, Clock>;
  lamport: number;
  site: string;
}

export interface Applied { op: Op; inverse: OpDraft[] }

const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);

export function assertSafePath(path: string): void {
  for (const part of path.split('.')) {
    if (FORBIDDEN.has(part)) throw new Error(`Unsafe path segment: ${part}`);
  }
}

export function createDocState(doc: NovaDocument, site: string, clocks: Record<string, Clock> = {}, lamport = 0): DocState {
  return { doc, clocks, lamport, site };
}

export function nextClock(state: DocState): Clock {
  state.lamport += 1;
  return { l: state.lamport, s: state.site };
}

function observeClock(state: DocState, clock: Clock): void {
  if (clock.l > state.lamport) state.lamport = clock.l;
}

function keyFor(op: OpDraft): string {
  switch (op.k) {
    // Add and delete share one key so a stale add can never resurrect a deleted node.
    case 'node.add': return `n:${op.id}:exists`;
    case 'node.del': return `n:${op.id}:exists`;
    case 'node.move': return `n:${op.id}:move`;
    case 'node.set': return `n:${op.id}:${op.path}`;
    case 'screen.add': return `s:${op.screen.id}:add`;
    case 'screen.del': return `s:${op.id}:del`;
    case 'screen.set': return `s:${op.id}:${op.path}`;
    case 'doc.set': return `d:${op.path}`;
    case 'doc.replace': return 'd:replace';
    case 'asset.add': return `a:${op.asset.id}:add`;
    case 'asset.del': return `a:${op.id}:del`;
    case 'component.add': return `c:${op.component.id}:add`;
    case 'component.del': return `c:${op.id}:del`;
  }
}

function isStale(state: DocState, key: string, clock: Clock): boolean {
  const prev = state.clocks[key];
  if (!prev) return false;
  return compareClock(clock, prev) <= 0;
}

/* --------------------------------------------------------------- tree utils */

export function sortChildren(children: NovaNode[]): NovaNode[] {
  return [...children].sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : a.id < b.id ? -1 : 1));
}

export function sortScreens(screens: Screen[]): Screen[] {
  return [...screens].sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : a.id < b.id ? -1 : 1));
}

export function parentChildrenArray(doc: NovaDocument, parentId: string | null): NovaNode[] | null {
  if (parentId === null) return null;
  for (const screen of doc.screens) {
    const node = findNode(screen.nodes, parentId);
    if (node) return node.children;
  }
  return null;
}

function findScreenOf(doc: NovaDocument, nodeId: string): Screen | null {
  for (const screen of doc.screens) {
    if (findNode(screen.nodes, nodeId)) return screen;
  }
  return null;
}

function insertSorted(children: NovaNode[], node: NovaNode): void {
  children.push(node);
  children.sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : a.id < b.id ? -1 : 1));
}

function removeNodeFromTree(doc: NovaDocument, id: string): NovaNode | null {
  const visit = (children: NovaNode[]): NovaNode | null => {
    const index = children.findIndex((c) => c.id === id);
    if (index >= 0) return children.splice(index, 1)[0];
    for (const child of children) {
      const found = visit(child.children);
      if (found) return found;
    }
    return null;
  };
  for (const screen of doc.screens) {
    const found = visit(screen.nodes);
    if (found) return found;
  }
  return null;
}

export function getByPath(target: unknown, path: string): unknown {
  let cursor: unknown = target;
  for (const part of path.split('.')) {
    if (cursor === null || typeof cursor !== 'object') return undefined;
    cursor = (cursor as Record<string, unknown>)[part];
  }
  return cursor;
}

export function setByPath(target: unknown, path: string, value: unknown): void {
  assertSafePath(path);
  const parts = path.split('.');
  let cursor = target as Record<string, unknown>;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    const next = cursor[part];
    if (next === null || typeof next !== 'object') {
      cursor[part] = {};
    }
    cursor = cursor[part] as Record<string, unknown>;
  }
  cursor[parts[parts.length - 1]] = value;
}

/* ------------------------------------------------------------------ apply */

function applyOne(state: DocState, op: Op): OpDraft[] {
  const inverse: OpDraft[] = [];
  observeClock(state, op.clock);
  const key = keyFor(op);
  if (isStale(state, key, op.clock)) return inverse;
  state.clocks[key] = op.clock;

  switch (op.k) {
    case 'node.add': {
      const screen = state.doc.screens.find((s) => s.id === op.screenId) ?? state.doc.screens[0];
      const existingScreen = findScreenOf(state.doc, op.id);
      const existing = existingScreen ? findNodeLocation(existingScreen, op.id) : null;
      if (existing && existingScreen) {
        const arr = existing.parent ? existing.parent.children : existingScreen.nodes;
        arr[existing.index] = op.node;
      } else {
        const parent = op.parentId ? findNode(screen.nodes, op.parentId) : null;
        const arr = parent ? parent.children : screen.nodes;
        insertSorted(arr, op.node);
      }
      inverse.push({ k: 'node.del', id: op.id });
      break;
    }
    case 'node.del': {
      const screen = findScreenOf(state.doc, op.id);
      if (!screen) break;
      const loc = findNodeLocation(screen, op.id);
      const removed = removeNodeFromTree(state.doc, op.id);
      if (removed && loc) {
        inverse.push({ k: 'node.add', id: removed.id, screenId: screen.id, parentId: loc.parent?.id ?? null, node: removed });
      }
      break;
    }
    case 'node.move': {
      const screen = findScreenOf(state.doc, op.id);
      if (!screen) break;
      const loc = findNodeLocation(screen, op.id);
      if (!loc) break;
      if (op.parentId && (op.parentId === op.id || findNode(loc.node.children, op.parentId))) break;
      const prevParent = loc.parent?.id ?? null;
      const prevOrder = loc.node.order;
      removeNodeFromTree(state.doc, op.id);
      const targetScreen = state.doc.screens.find((s) => s.id === op.screenId) ?? screen;
      const newParent = op.parentId ? findNode(targetScreen.nodes, op.parentId) : null;
      const arr = newParent ? newParent.children : targetScreen.nodes;
      loc.node.order = op.order;
      insertSorted(arr, loc.node);
      inverse.push({ k: 'node.move', id: op.id, screenId: screen.id, parentId: prevParent, order: prevOrder });
      break;
    }
    case 'node.set': {
      const screen = findScreenOf(state.doc, op.id);
      if (!screen) break;
      const node = findNode(screen.nodes, op.id);
      if (!node) break;
      const prev = getByPath(node, op.path);
      setByPath(node, op.path, op.value);
      inverse.push({ k: 'node.set', id: op.id, path: op.path, value: prev });
      break;
    }
    case 'screen.add': {
      if (state.doc.screens.some((s) => s.id === op.screen.id)) {
        const idx = state.doc.screens.findIndex((s) => s.id === op.screen.id);
        state.doc.screens[idx] = op.screen;
      } else {
        state.doc.screens.push(op.screen);
      }
      state.doc.screens = sortScreens(state.doc.screens);
      if (!state.doc.screens.some((s) => s.id === state.doc.activeScreenId)) state.doc.activeScreenId = op.screen.id;
      inverse.push({ k: 'screen.del', id: op.screen.id });
      break;
    }
    case 'screen.del': {
      const idx = state.doc.screens.findIndex((s) => s.id === op.id);
      if (idx < 0) break;
      const [removed] = state.doc.screens.splice(idx, 1);
      inverse.push({ k: 'screen.add', screen: removed });
      if (state.doc.activeScreenId === op.id) state.doc.activeScreenId = state.doc.screens[0]?.id ?? '';
      break;
    }
    case 'screen.set': {
      const screen = state.doc.screens.find((s) => s.id === op.id);
      if (!screen) break;
      const prev = getByPath(screen, op.path);
      setByPath(screen, op.path, op.value);
      inverse.push({ k: 'screen.set', id: op.id, path: op.path, value: prev });
      break;
    }
    case 'doc.set': {
      const prev = getByPath(state.doc, op.path);
      setByPath(state.doc, op.path, op.value);
      inverse.push({ k: 'doc.set', path: op.path, value: prev });
      break;
    }
    case 'doc.replace': {
      const prev = state.doc;
      state.doc = { ...op.doc, updatedAt: new Date().toISOString() };
      inverse.push({ k: 'doc.replace', doc: prev });
      break;
    }
    case 'asset.add': {
      const idx = state.doc.assets.findIndex((a) => a.id === op.asset.id);
      if (idx >= 0) state.doc.assets[idx] = op.asset;
      else state.doc.assets.push(op.asset);
      inverse.push({ k: 'asset.del', id: op.asset.id });
      break;
    }
    case 'asset.del': {
      const idx = state.doc.assets.findIndex((a) => a.id === op.id);
      if (idx < 0) break;
      const [removed] = state.doc.assets.splice(idx, 1);
      inverse.push({ k: 'asset.add', asset: removed });
      break;
    }
    case 'component.add': {
      const idx = state.doc.components.findIndex((c) => c.id === op.component.id);
      if (idx >= 0) state.doc.components[idx] = op.component;
      else state.doc.components.push(op.component);
      inverse.push({ k: 'component.del', id: op.component.id });
      break;
    }
    case 'component.del': {
      const idx = state.doc.components.findIndex((c) => c.id === op.id);
      if (idx < 0) break;
      const [removed] = state.doc.components.splice(idx, 1);
      inverse.push({ k: 'component.add', component: removed });
      break;
    }
  }
  state.doc.updatedAt = new Date().toISOString();
  return inverse;
}

/** Apply a local draft, assigning a fresh clock. Returns the op plus its inverse. */
export function applyDraft(state: DocState, draft: OpDraft): Applied {
  const op = { ...draft, clock: nextClock(state) } as Op;
  const inverse = applyOne(state, op);
  return { op, inverse };
}

/** Apply a remote op (already clocked). */
export function applyRemote(state: DocState, op: Op): void {
  applyOne(state, op);
}

export function applyDrafts(state: DocState, drafts: OpDraft[]): Applied[] {
  return drafts.map((d) => applyDraft(state, d));
}

/* -------------------------------------------------------------- primitives */

export function draftSet(nodeId: string, path: string, value: unknown): OpDraft {
  return { k: 'node.set', id: nodeId, path, value };
}

export function draftSetScreen(screenId: string, path: string, value: unknown): OpDraft {
  return { k: 'screen.set', id: screenId, path, value };
}

export function draftSetDoc(path: string, value: unknown): OpDraft {
  return { k: 'doc.set', path, value };
}

export function draftReplaceDoc(doc: NovaDocument): OpDraft {
  return { k: 'doc.replace', doc };
}

export function orderForInsert(children: NovaNode[], index: number): string {
  const sorted = sortChildren(children);
  const before = index > 0 ? sorted[index - 1]?.order : undefined;
  const after = index >= 0 ? sorted[index]?.order : undefined;
  return orderBetween(before, after);
}

export function draftAddNode(
  state: DocState, screenId: string, parentId: string | null, node: NovaNode, index?: number,
): OpDraft {
  const screen = state.doc.screens.find((s) => s.id === screenId) ?? state.doc.screens[0];
  const parent = parentId ? findNode(screen.nodes, parentId) : null;
  const siblings = parent ? parent.children : screen.nodes;
  const at = index ?? siblings.length;
  const order = orderForInsert(siblings, at);
  const placed: NovaNode = { ...node, order };
  return { k: 'node.add', id: placed.id, screenId: screen.id, parentId, node: placed };
}

export function draftMoveNode(
  state: DocState, nodeId: string, newParentId: string | null, index?: number,
): OpDraft {
  const screen = findScreenOf(state.doc, nodeId) ?? state.doc.screens[0];
  const parent = newParentId ? findNode(screen.nodes, newParentId) : null;
  const siblings = (parent ? parent.children : screen.nodes).filter((c) => c.id !== nodeId);
  const at = index === undefined ? siblings.length : Math.max(0, Math.min(index, siblings.length));
  return { k: 'node.move', id: nodeId, screenId: screen.id, parentId: newParentId, order: orderForInsert(siblings, at) };
}

export function draftDeleteNode(nodeId: string): OpDraft {
  return { k: 'node.del', id: nodeId };
}

/* ------------------------------------------------------------- higher level */

export interface GroupResult { drafts: OpDraft[]; groupId: string }

export function buildGroup(
  state: DocState, screenId: string, ids: string[], layout?: LayoutResult,
): GroupResult | null {
  const screen = state.doc.screens.find((s) => s.id === screenId);
  if (!screen || ids.length === 0) return null;
  const result = layout ?? computeLayout(screen);
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const id of ids) {
    const r = result.rects.get(id);
    if (!r) continue;
    minX = Math.min(minX, r.x); minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width); maxY = Math.max(maxY, r.y + r.height);
  }
  if (!Number.isFinite(minX)) return null;
  const bounds: Rect = { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  const template = findNode(screen.nodes, ids[0]);
  const group: NovaNode = {
    ...structuredClone(template!),
    id: `f_grp_${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
    type: 'group',
    name: 'Group',
    frame: bounds,
    children: [],
    style: {
      ...structuredClone(template!.style),
      fill: 'transparent', stroke: 'transparent', strokeWidth: 0, shadows: [],
      glass: { ...template!.style.glass, enabled: false },
    },
    layout: { mode: 'absolute', gap: 0, padding: { top: 0, right: 0, bottom: 0, left: 0 }, justify: 'start', align: 'start', columns: 2, wrap: false },
    interactions: [],
    hidden: false,
    locked: false,
  };
  const drafts: OpDraft[] = [draftAddNode(state, screenId, null, group)];
  for (const id of ids) {
    const abs = result.rects.get(id);
    if (!abs) continue;
    drafts.push(draftMoveNode(state, id, group.id));
    drafts.push({ k: 'node.set', id, path: 'frame', value: { ...abs, x: abs.x - bounds.x, y: abs.y - bounds.y } });
  }
  return { drafts, groupId: group.id };
}

export function buildUngroup(state: DocState, groupId: string): OpDraft[] {
  const screen = findScreenOf(state.doc, groupId);
  if (!screen) return [];
  const loc = findNodeLocation(screen, groupId);
  if (!loc || loc.node.type !== 'group') return [];
  const group = loc.node;
  const parentId = loc.parent?.id ?? null;
  const drafts: OpDraft[] = [];
  for (const child of group.children) {
    drafts.push(draftMoveNode(state, child.id, parentId));
    drafts.push({
      k: 'node.set', id: child.id, path: 'frame',
      value: { x: child.frame.x + group.frame.x, y: child.frame.y + group.frame.y, width: child.frame.width, height: child.frame.height },
    });
  }
  drafts.push(draftDeleteNode(groupId));
  return drafts;
}

export function buildDuplicate(state: DocState, screenId: string, ids: string[]): OpDraft[] {
  const screen = state.doc.screens.find((s) => s.id === screenId);
  if (!screen) return [];
  const drafts: OpDraft[] = [];
  for (const id of ids) {
    const loc = findNodeLocation(screen, id);
    if (!loc) continue;
    const copy = structuredClone(loc.node);
    const assignIds = (node: NovaNode) => {
      node.id = `n_${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`;
      node.name = `${node.name} copy`;
      node.children.forEach(assignIds);
    };
    assignIds(copy);
    copy.frame = { ...copy.frame, x: copy.frame.x + 24, y: copy.frame.y + 24 };
    drafts.push(draftAddNode(state, screenId, loc.parent?.id ?? null, copy, loc.index + 1));
  }
  return drafts;
}

export function buildReorder(state: DocState, nodeId: string, direction: -1 | 1): OpDraft | null {
  const screen = findScreenOf(state.doc, nodeId);
  if (!screen) return null;
  const loc = findNodeLocation(screen, nodeId);
  if (!loc) return null;
  const siblings = loc.parent ? loc.parent.children : screen.nodes;
  const sorted = sortChildren(siblings);
  const current = sorted.findIndex((n) => n.id === nodeId);
  const target = current + direction;
  if (target < 0 || target >= sorted.length) return null;
  return draftMoveNode(state, nodeId, loc.parent?.id ?? null, target);
}
