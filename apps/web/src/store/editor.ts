import { create } from 'zustand';
import {
  ADAPTERS, applyDraft, applyDrafts, applyRemote, buildDuplicate, buildGroup, buildReorder, buildUngroup, computeLayout,
  createComponentNode, createDocState, createScreen, draftAddNode, draftDeleteNode, draftMoveNode,
  draftReplaceDoc, draftSet, draftSetDoc, draftSetScreen, findNode, findNodeLocation, flattenNodes,
  getActiveScreen, HistoryStack, newId, newSiteId, normalizeDocument,
  type DesignTokens, type DeviceSpec, type DocState, type FormatId, type NovaDocument, type NovaNode,
  type NodeType, type Op, type OpDraft, type Rect, type Screen,
} from '@nova/core';
import { api, ApiError, assetUrl, getToken, type Asset, type Capabilities, type Comment, type Presence, type ProjectSummary, type Role, type User } from '../lib/api';
import { collab, type CollabStatus } from '../lib/collab';

export type EditorMode = 'design' | 'preview' | 'test' | 'code';
export type SaveState = 'saved' | 'saving' | 'dirty' | 'offline' | 'error';

interface Recovery { doc: NovaDocument; at: string; rev: number }

interface EditorState {
  projectId: string | null;
  project: ProjectSummary | null;
  doc: NovaDocument | null;
  state: DocState | null;
  history: HistoryStack;
  historyVersion: number;
  selection: string[];
  activeScreenId: string;
  mode: EditorMode;
  zoom: number;
  pan: { x: number; y: number };
  previewDevice: DeviceSpec;
  previewOrientation: 'portrait' | 'landscape';
  previewSafeArea: boolean;
  codeFormat: FormatId;
  role: Role;
  capabilities: Capabilities;
  members: (User & { role: Role })[];
  presence: Presence[];
  comments: Comment[];
  commentTarget: string | null;
  versions: { id: string; label: string; createdAt: string; createdBy: string | null }[];
  assets: Asset[];
  saveState: SaveState;
  collabStatus: CollabStatus;
  collabDetail: string | null;
  rev: number;
  version: number;
  loading: boolean;
  error: string | null;
  recovery: Recovery | null;
  clipboard: NovaNode[];
  pendingCount: number;
  lastSavedAt: string | null;
  load: (projectId: string) => Promise<void>;
  unload: () => void;
  dispatch: (label: string, drafts: OpDraft[]) => void;
  undo: () => void;
  redo: () => void;
  select: (ids: string[], additive?: boolean) => void;
  selectAll: () => void;
  setMode: (mode: EditorMode) => void;
  setZoom: (zoom: number) => void;
  setPan: (pan: { x: number; y: number }) => void;
  setActiveScreen: (screenId: string) => void;
  setPreviewDevice: (device: DeviceSpec) => void;
  setPreviewOrientation: (orientation: 'portrait' | 'landscape') => void;
  setPreviewSafeArea: (enabled: boolean) => void;
  setCodeFormat: (format: FormatId) => void;
  addComponent: (type: NodeType, parentId?: string | null, position?: { x: number; y: number }) => void;
  insertNodes: (nodes: NovaNode[], parentId?: string | null) => void;
  deleteSelection: () => void;
  duplicateSelection: () => void;
  groupSelection: () => void;
  ungroupSelection: () => void;
  reorderSelection: (direction: -1 | 1) => void;
  moveSelectionBy: (dx: number, dy: number) => void;
  setFrameField: (field: keyof Rect, value: number) => void;
  setFrame: (nodeId: string, frame: Rect) => void;
  setStylePath: (path: string, value: unknown) => void;
  setTextPath: (path: string, value: unknown) => void;
  setLayoutPath: (path: string, value: unknown) => void;
  setConstraint: (axis: 'horizontal' | 'vertical', value: string) => void;
  setPropField: (key: string, value: unknown) => void;
  setStateOverride: (state: string, patch: Record<string, unknown>) => void;
  setInteractions: (nodeId: string, interactions: NovaNode['interactions']) => void;
  renameNode: (nodeId: string, name: string) => void;
  toggleLock: (nodeId: string) => void;
  toggleHidden: (nodeId: string) => void;
  moveNode: (nodeId: string, parentId: string | null, index: number) => void;
  copySelection: () => void;
  paste: () => void;
  addScreen: (name?: string) => void;
  duplicateScreen: (screenId: string) => void;
  deleteScreen: (screenId: string) => void;
  renameScreen: (screenId: string, name: string) => void;
  setScreenPath: (path: string, value: unknown) => void;
  setToken: (path: string, value: unknown) => void;
  setDocMeta: (path: string, value: unknown) => void;
  setProjectName: (name: string) => void;
  setCommentTarget: (nodeId: string | null) => void;
  refreshComments: () => Promise<void>;
  addComment: (body: string, nodeId?: string | null, parentId?: string | null) => Promise<void>;
  resolveComment: (commentId: string, resolved: boolean) => Promise<void>;
  deleteComment: (commentId: string) => Promise<void>;
  refreshAssets: () => Promise<void>;
  uploadAsset: (file: File) => Promise<void>;
  removeAsset: (assetId: string) => Promise<void>;
  refreshVersions: () => Promise<void>;
  saveVersion: (label?: string) => Promise<void>;
  restoreVersion: (versionId: string) => Promise<void>;
  refreshMembers: () => Promise<void>;
  saveNow: () => Promise<void>;
  restoreRecovery: () => void;
  discardRecovery: () => void;
  sendCursor: (x: number, y: number) => void;
  applyProjectPatch: (patch: Partial<ProjectSummary>) => void;
}

const siteKey = 'nova.site';
function getSiteId(): string {
  try {
    const existing = sessionStorage.getItem(siteKey);
    if (existing) return existing;
    const created = newSiteId();
    sessionStorage.setItem(siteKey, created);
    return created;
  } catch {
    return newSiteId();
  }
}

let pendingOps: Op[] = [];
let backupTimer: ReturnType<typeof setTimeout> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

async function pushThumbnail(projectId: string, doc: NovaDocument): Promise<void> {
  try {
    const screen = getActiveScreen(doc);
    const file = ADAPTERS.svg.generate(doc, { screenIds: [screen.id] })[0];
    const svg = typeof file?.content === 'string' ? file.content : '';
    if (!svg || svg.length > 300_000) return;
    await api.projects.update(projectId, { thumbnail: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` });
  } catch {
    // Thumbnails are best effort and must never block saving.
  }
}

function backupKey(projectId: string): string {
  return `nova.backup.${projectId}`;
}

function writeBackup(projectId: string, doc: NovaDocument, rev: number): void {
  try {
    localStorage.setItem(backupKey(projectId), JSON.stringify({ doc, rev, at: new Date().toISOString() }));
  } catch {
    /* quota exceeded: ignore */
  }
}

function readBackup(projectId: string): { doc: NovaDocument; rev: number; at: string } | null {
  try {
    const raw = localStorage.getItem(backupKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.doc) return null;
    return parsed;
  } catch {
    return null;
  }
}

function clearBackup(projectId: string): void {
  try {
    localStorage.removeItem(backupKey(projectId));
  } catch {
    /* ignore */
  }
}

function emptyCapabilities(): Capabilities {
  return { edit: false, comment: false, invite: false, manage: false, export: false, delete: false };
}

export const useEditor = create<EditorState>((set, get) => {
  const scheduleBackup = () => {
    if (backupTimer) clearTimeout(backupTimer);
    backupTimer = setTimeout(() => {
      const { projectId, doc, rev } = get();
      if (projectId && doc) writeBackup(projectId, doc, rev);
    }, 900);
  };

  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { void get().saveNow(); }, 1400);
  };

  const commit = (label: string, drafts: OpDraft[]) => {
    const s = get();
    if (!s.state || !s.doc || !drafts.length) return;
    if (!s.capabilities.edit) return;
    const applied = applyDrafts(s.state, drafts);
    if (!applied.length) return;
    const ops = applied.map((a) => a.op);
    const inverse = applied.flatMap((a) => a.inverse);
    s.history.push({ label, forward: drafts, inverse, at: Date.now() });
    const sent = collab.sendOps(ops);
    if (!sent) {
      pendingOps.push(...ops);
    }
    set({
      doc: s.state.doc,
      version: s.version + 1,
      historyVersion: s.historyVersion + 1,
      saveState: sent ? 'saving' : 'dirty',
      pendingCount: pendingOps.length,
    });
    scheduleBackup();
    if (sent) set({ saveState: 'saving' });
    else scheduleSave();
  };

  const broadcastApplied = (applied: ReturnType<typeof applyDrafts>) => {
    const ops = applied.map((a) => a.op);
    const sent = collab.sendOps(ops);
    if (!sent) pendingOps.push(...ops);
    set({ pendingCount: pendingOps.length });
    scheduleBackup();
  };

  return {
    projectId: null,
    project: null,
    doc: null,
    state: null,
    history: new HistoryStack(150),
    historyVersion: 0,
    selection: [],
    activeScreenId: '',
    mode: 'design',
    zoom: 1,
    pan: { x: 0, y: 0 },
    previewDevice: { presetId: 'phone-standard', name: 'Phone · Standard', width: 393, height: 852, dpi: 420, pixelRatio: 3, orientation: 'portrait', safeArea: { top: 59, right: 0, bottom: 34, left: 0 }, displayScale: 1, category: 'phone' },
    previewOrientation: 'portrait',
    previewSafeArea: true,
    codeFormat: 'compose',
    role: 'viewer',
    capabilities: emptyCapabilities(),
    members: [],
    presence: [],
    comments: [],
    commentTarget: null,
    versions: [],
    assets: [],
    saveState: 'saved',
    collabStatus: 'idle',
    collabDetail: null,
    rev: 0,
    version: 0,
    loading: false,
    error: null,
    recovery: null,
    clipboard: [],
    pendingCount: 0,
    lastSavedAt: null,

    async load(projectId) {
      get().unload();
      set({ loading: true, error: null, projectId });
      try {
        const detail = await api.projects.get(projectId);
        const doc = normalizeDocument(detail.project.doc);
        const site = getSiteId();
        const state = createDocState(doc, site);
        const screenId = doc.screens.some((s) => s.id === doc.activeScreenId) ? doc.activeScreenId : doc.screens[0].id;
        const backup = readBackup(projectId);
        const recovery = backup && backup.rev === detail.project.rev && JSON.stringify(backup.doc) !== JSON.stringify(doc)
          ? { doc: normalizeDocument(backup.doc), at: backup.at, rev: backup.rev }
          : null;
        set({
          project: detail.project,
          doc,
          state,
          history: new HistoryStack(150),
          historyVersion: 0,
          selection: [],
          activeScreenId: screenId,
          mode: 'design',
          zoom: 1,
          pan: { x: 0, y: 0 },
          previewDevice: doc.device,
          previewOrientation: doc.device.orientation,
          codeFormat: (doc.format as FormatId) || 'compose',
          role: detail.project.role,
          capabilities: detail.capabilities,
          members: detail.members as never,
          presence: detail.presence,
          comments: [],
          versions: detail.versions,
          assets: [],
          loading: false,
          rev: detail.project.rev,
          version: 1,
          recovery,
          saveState: 'saved',
          pendingCount: 0,
          lastSavedAt: detail.project.updatedAt,
        });
        if (!detail.project.thumbnail) void pushThumbnail(projectId, doc);

        const token = getToken();
        if (token) {
          collab.connect(projectId, token, {
            onInit(message) {
              const current = get();
              if (!current.state) return;
              const incoming = normalizeDocument(message.doc);
              const incomingState = createDocState(incoming, getSiteId(), message.clocks ?? {}, message.lamport ?? 0);
              if (pendingOps.length) {
                const rebased = pendingOps.map((op) => {
                  const { clock: _clock, ...draft } = op;
                  return applyDraft(incomingState, draft as OpDraft).op;
                });
                collab.sendOps(rebased);
                pendingOps = [];
              }
              set({
                state: incomingState,
                doc: { ...incomingState.doc },
                rev: message.rev ?? current.rev,
                role: message.role ?? current.role,
                presence: message.presence ?? [],
                version: current.version + 1,
                pendingCount: pendingOps.length,
              });
            },
            onOps(message) {
              const current = get();
              if (!current.state) return;
              for (const op of message.ops as Op[]) applyRemote(current.state, op);
              set({
                doc: { ...current.state.doc },
                version: current.version + 1,
                rev: message.rev ?? current.rev,
              });
              scheduleBackup();
            },
            onPresence(users) {
              set({ presence: users });
            },
            onSnapshot(message) {
              const current = get();
              const next = createDocState(normalizeDocument(message.doc), getSiteId());
              set({
                state: next,
                doc: next.doc,
                rev: message.rev ?? current.rev,
                version: current.version + 1,
                selection: [],
              });
            },
            onNotification(notification) {
              window.dispatchEvent(new CustomEvent('nova:notification', { detail: notification }));
            },
            onComment(message) {
              if (message.type === 'comment' && message.comment) {
                set({ comments: [...get().comments.filter((c) => c.id !== message.comment.id), message.comment] });
              } else if (message.type === 'comment:update' && message.comment) {
                set({ comments: get().comments.map((c) => (c.id === message.comment.id ? message.comment : c)) });
              } else if (message.type === 'comment:delete') {
                set({ comments: get().comments.filter((c) => c.id !== message.commentId) });
              }
            },
            onAck(message) {
              const current = get();
              set({
                saveState: pendingOps.length ? 'saving' : 'saved',
                rev: typeof message.rev === 'number' ? message.rev : current.rev,
                lastSavedAt: new Date().toISOString(),
                pendingCount: pendingOps.length,
              });
              if (current.projectId && !pendingOps.length) clearBackup(current.projectId);
            },
            onStatus(status, detail) {
              set({ collabStatus: status, collabDetail: detail ?? null });
            },
          });
        }
        void get().refreshComments();
        void get().refreshAssets();
        void get().refreshVersions();
      } catch (error) {
        set({
          loading: false,
          error: error instanceof ApiError ? error.message : 'Unable to open this project',
        });
      }
    },

    unload() {
      const { projectId, doc, rev } = get();
      if (projectId && doc) writeBackup(projectId, doc, rev);
      collab.close();
      if (backupTimer) { clearTimeout(backupTimer); backupTimer = null; }
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      pendingOps = [];
      set({
        projectId: null, project: null, doc: null, state: null, selection: [], presence: [], comments: [],
        history: new HistoryStack(150), historyVersion: 0, recovery: null, clipboard: [], pendingCount: 0,
        collabStatus: 'idle', loading: false, error: null, version: 0,
      });
    },

    dispatch(label, drafts) {
      commit(label, drafts);
    },

    undo() {
      const s = get();
      if (!s.state || !s.capabilities.edit) return;
      const entry = s.history.undo();
      if (!entry) return;
      const state = s.state;
      const applied = applyDrafts(state, entry.inverse);
      broadcastApplied(applied);
      set({
        doc: state.doc,
        version: s.version + 1,
        historyVersion: s.historyVersion + 1,
        selection: s.selection.filter((id) => flattenNodes(getActiveScreen(state.doc).nodes).some((n) => n.id === id)),
      });
    },

    redo() {
      const s = get();
      if (!s.state || !s.capabilities.edit) return;
      const entry = s.history.redo();
      if (!entry) return;
      const applied = applyDrafts(s.state, entry.forward);
      broadcastApplied(applied);
      set({ doc: s.state.doc, version: s.version + 1, historyVersion: s.historyVersion + 1 });
    },

    select(ids, additive = false) {
      const current = get().selection;
      const next = additive
        ? (ids.every((id) => current.includes(id)) ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])])
        : ids;
      set({ selection: next });
      collab.sendSelection(next);
      const editing = next.length === 1 ? next[0] : null;
      collab.sendEditing(editing);
    },

    selectAll() {
      const s = get();
      if (!s.doc) return;
      const screen = getActiveScreen(s.doc);
      get().select(flattenNodes(screen.nodes).map((n) => n.id));
    },

    setMode(mode) {
      set({ mode });
      if (mode !== 'design') {
        set({ selection: [] });
        collab.sendSelection([]);
      }
    },
    setZoom(zoom) { set({ zoom: Math.max(0.1, Math.min(4, zoom)) }); },
    setPan(pan) { set({ pan }); },
    setActiveScreen(screenId) {
      const s = get();
      if (!s.state) return;
      s.state.doc.activeScreenId = screenId;
      set({ activeScreenId: screenId, doc: s.state.doc, version: s.version + 1, selection: [] });
    },
    setPreviewDevice(device) {
      set({ previewDevice: device, previewOrientation: device.orientation });
    },
    setPreviewOrientation(orientation) {
      set({ previewOrientation: orientation });
    },
    setPreviewSafeArea(enabled) { set({ previewSafeArea: enabled }); },
    setCodeFormat(format) { set({ codeFormat: format }); },

    addComponent(type, parentId = null, position) {
      const s = get();
      if (!s.doc || !s.state) return;
      const screen = getActiveScreen(s.doc);
      const targetParent = parentId ?? (s.selection.length === 1 ? (findNode(screen.nodes, s.selection[0])?.children ? s.selection[0] : null) : null);
      const parent = targetParent ? findNode(screen.nodes, targetParent) : null;
      const node = createComponentNode(type);
      const index = parent ? parent.children.length : screen.nodes.length;
      const offset = (index % 6) * 16;
      const center = {
        x: Math.round((screen.width - node.frame.width) / 2) + offset,
        y: Math.round((screen.height - node.frame.height) / 2) + offset,
      };
      node.frame = position
        ? { ...node.frame, x: Math.round(position.x - node.frame.width / 2), y: Math.round(position.y - node.frame.height / 2) }
        : { ...node.frame, ...center };
      if (parent && parent.layout.mode !== 'absolute') {
        node.frame = { ...node.frame, x: 0, y: 0 };
      }
      commit(`Add ${node.name}`, [draftAddNode(s.state, screen.id, targetParent, node, index)]);
      get().select([node.id]);
    },

    insertNodes(nodes, parentId = null) {
      const s = get();
      if (!s.doc || !s.state || !nodes.length) return;
      const screen = getActiveScreen(s.doc);
      const parent = parentId ? findNode(screen.nodes, parentId) : null;
      const drafts = nodes.map((node, offset) =>
        draftAddNode(s.state!, screen.id, parentId, node, (parent ? parent.children.length : screen.nodes.length) + offset));
      commit(nodes.length > 1 ? `Insert ${nodes.length} elements` : `Insert ${nodes[0].name}`, drafts);
      get().select(nodes.map((node) => node.id));
    },

    deleteSelection() {
      const s = get();
      if (!s.doc || !s.state || !s.selection.length) return;
      const screen = getActiveScreen(s.doc);
      const selected = new Set(s.selection);
      const roots = s.selection.filter((id) => {
        let cursor = id;
        for (;;) {
          const loc = findNodeLocation(screen, cursor);
          const parentId = loc?.parent?.id;
          if (!parentId) return true;
          if (selected.has(parentId)) return false;
          cursor = parentId;
        }
      });
      const drafts = roots.map((id) => draftDeleteNode(id));
      commit(roots.length > 1 ? `Delete ${roots.length} elements` : 'Delete element', drafts);
      get().select([]);
    },

    duplicateSelection() {
      const s = get();
      if (!s.doc || !s.state || !s.selection.length) return;
      const screen = getActiveScreen(s.doc);
      const drafts = buildDuplicate(s.state, screen.id, s.selection);
      if (!drafts.length) return;
      commit('Duplicate', drafts);
      get().select(drafts.flatMap((draft) => (draft.k === 'node.add' ? [draft.id] : [])));
    },

    groupSelection() {
      const s = get();
      if (!s.doc || !s.state || s.selection.length < 2) return;
      const screen = getActiveScreen(s.doc);
      const group = buildGroup(s.state, screen.id, s.selection);
      if (!group) return;
      commit('Group', group.drafts);
      get().select([group.groupId]);
    },

    ungroupSelection() {
      const s = get();
      if (!s.doc || !s.state || !s.selection.length) return;
      const screen = getActiveScreen(s.doc);
      const drafts: OpDraft[] = [];
      const childIds: string[] = [];
      for (const id of s.selection) {
        const loc = findNodeLocation(screen, id);
        if (!loc || loc.node.type !== 'group') continue;
        childIds.push(...loc.node.children.map((c) => c.id));
        drafts.push(...buildUngroup(s.state, id));
      }
      if (!drafts.length) return;
      commit('Ungroup', drafts);
      get().select(childIds);
    },

    reorderSelection(direction) {
      const s = get();
      if (!s.state || !s.selection.length) return;
      const drafts = s.selection
        .map((id) => buildReorder(s.state!, id, direction))
        .filter((d): d is OpDraft => Boolean(d));
      if (drafts.length) commit(direction < 0 ? 'Move backward' : 'Move forward', drafts);
    },

    moveSelectionBy(dx, dy) {
      const s = get();
      if (!s.doc || !s.state || !s.selection.length) return;
      const screen = getActiveScreen(s.doc);
      const drafts: OpDraft[] = [];
      for (const id of s.selection) {
        const node = findNode(screen.nodes, id);
        if (!node || node.locked) continue;
        drafts.push(draftSet(id, 'frame', { ...node.frame, x: Math.round(node.frame.x + dx), y: Math.round(node.frame.y + dy) }));
      }
      if (drafts.length) commit('Move', drafts);
    },

    setFrameField(field, value) {
      const s = get();
      if (!s.doc || !s.state || !s.selection.length) return;
      const screen = getActiveScreen(s.doc);
      const drafts: OpDraft[] = [];
      for (const id of s.selection) {
        const node = findNode(screen.nodes, id);
        if (!node) continue;
        drafts.push(draftSet(id, 'frame', { ...node.frame, [field]: Math.max(field === 'width' || field === 'height' ? 1 : -9999, value) }));
      }
      if (drafts.length) commit('Resize', drafts);
    },

    setFrame(nodeId, frame) {
      const s = get();
      if (!s.state) return;
      commit('Resize', [draftSet(nodeId, 'frame', frame)]);
    },

    setStylePath(path, value) {
      const s = get();
      if (!s.state) return;
      const drafts = s.selection.map((id) => draftSet(id, `style.${path}`, value));
      if (drafts.length) commit('Change style', drafts);
    },

    setTextPath(path, value) {
      const s = get();
      if (!s.doc || !s.state) return;
      const screen = getActiveScreen(s.doc);
      const drafts = s.selection
        .filter((id) => findNode(screen.nodes, id)?.text)
        .map((id) => draftSet(id, `text.${path}`, value));
      if (drafts.length) commit('Edit text', drafts);
    },

    setLayoutPath(path, value) {
      const s = get();
      if (!s.state) return;
      const drafts = s.selection.map((id) => draftSet(id, `layout.${path}`, value));
      if (drafts.length) commit('Change layout', drafts);
    },

    setConstraint(axis, value) {
      const s = get();
      if (!s.state) return;
      const drafts = s.selection.map((id) => draftSet(id, `constraints.${axis}`, value));
      if (drafts.length) commit('Change constraints', drafts);
    },

    setPropField(key, value) {
      const s = get();
      if (!s.state) return;
      const drafts = s.selection.map((id) => draftSet(id, `props.${key}`, value));
      if (drafts.length) commit('Change property', drafts);
    },

    setStateOverride(state, patch) {
      const s = get();
      if (!s.state) return;
      const drafts = s.selection.map((id) => draftSet(id, `states.${state}`, patch));
      if (drafts.length) commit('Change state', drafts);
    },

    setInteractions(nodeId, interactions) {
      const s = get();
      if (!s.state) return;
      commit('Change interactions', [draftSet(nodeId, 'interactions', interactions)]);
    },

    renameNode(nodeId, name) {
      const s = get();
      if (!s.state) return;
      commit('Rename', [draftSet(nodeId, 'name', name)]);
    },

    toggleLock(nodeId) {
      const s = get();
      if (!s.doc || !s.state) return;
      const node = findNode(getActiveScreen(s.doc).nodes, nodeId);
      if (!node) return;
      commit(node.locked ? 'Unlock' : 'Lock', [draftSet(nodeId, 'locked', !node.locked)]);
    },

    toggleHidden(nodeId) {
      const s = get();
      if (!s.doc || !s.state) return;
      const node = findNode(getActiveScreen(s.doc).nodes, nodeId);
      if (!node) return;
      commit(node.hidden ? 'Show' : 'Hide', [draftSet(nodeId, 'hidden', !node.hidden)]);
    },

    moveNode(nodeId, parentId, index) {
      const s = get();
      if (!s.state || !s.doc) return;
      if (parentId === nodeId) return;
      const screen = getActiveScreen(s.doc);
      if (parentId && findNode(findNode(screen.nodes, nodeId)?.children ?? [], parentId)) return;
      commit('Reorder', [draftMoveNode(s.state, nodeId, parentId, index)]);
    },

    copySelection() {
      const s = get();
      if (!s.doc || !s.selection.length) return;
      const screen = getActiveScreen(s.doc);
      const nodes = s.selection.map((id) => findNode(screen.nodes, id)).filter((n): n is NovaNode => Boolean(n));
      set({ clipboard: nodes.map((n) => structuredClone(n)) });
    },

    paste() {
      const s = get();
      if (!s.state || !s.doc || !s.clipboard.length) return;
      const screen = getActiveScreen(s.doc);
      const drafts: OpDraft[] = [];
      const newIds: string[] = [];
      for (const source of s.clipboard) {
        const copy = structuredClone(source);
        const reassign = (node: NovaNode) => {
          node.id = newId(node.type === 'frame' || node.type === 'group' ? 'f' : 'n');
          newIds.push(node.id);
          node.children.forEach(reassign);
        };
        reassign(copy);
        copy.frame = { ...copy.frame, x: copy.frame.x + 28, y: copy.frame.y + 28 };
        drafts.push(draftAddNode(s.state, screen.id, null, copy, screen.nodes.length));
      }
      commit('Paste', drafts);
      get().select(newIds);
    },

    addScreen(name) {
      const s = get();
      if (!s.state || !s.doc) return;
      const device = s.doc.device;
      const screen = createScreen(name ?? `Screen ${s.doc.screens.length + 1}`, device.width, device.height);
      commit('Add screen', [
        { k: 'screen.add', screen },
        draftSetDoc('activeScreenId', screen.id),
      ]);
      set({ activeScreenId: screen.id });
    },

    duplicateScreen(screenId) {
      const s = get();
      if (!s.state || !s.doc) return;
      const source = s.doc.screens.find((sc) => sc.id === screenId);
      if (!source) return;
      const copy = structuredClone(source);
      copy.id = newId('scr');
      copy.name = `${source.name} copy`;
      const reassign = (node: NovaNode) => {
        node.id = newId(node.type === 'frame' || node.type === 'group' ? 'f' : 'n');
        node.children.forEach(reassign);
      };
      copy.nodes.forEach(reassign);
      commit('Duplicate screen', [
        { k: 'screen.add', screen: copy },
        draftSetDoc('activeScreenId', copy.id),
      ]);
      set({ activeScreenId: copy.id });
    },

    deleteScreen(screenId) {
      const s = get();
      if (!s.state || !s.doc || s.doc.screens.length <= 1) return;
      const remaining = s.doc.screens.filter((sc) => sc.id !== screenId);
      commit('Delete screen', [
        { k: 'screen.del', id: screenId },
        draftSetDoc('activeScreenId', remaining[0].id),
      ]);
      set({ activeScreenId: remaining[0].id, selection: [] });
    },

    renameScreen(screenId, name) {
      const s = get();
      if (!s.state) return;
      commit('Rename screen', [draftSetScreen(screenId, 'name', name)]);
    },

    setScreenPath(path, value) {
      const s = get();
      if (!s.state || !s.doc) return;
      commit('Change screen', [draftSetScreen(s.doc.activeScreenId, path, value)]);
    },

    setToken(path, value) {
      const s = get();
      if (!s.state) return;
      commit('Change design token', [draftSetDoc(`tokens.${path}`, value)]);
    },

    setDocMeta(path, value) {
      const s = get();
      if (!s.state) return;
      commit('Change project metadata', [draftSetDoc(`meta.${path}`, value)]);
    },

    setProjectName(name) {
      const s = get();
      if (!s.state) return;
      commit('Rename project', [draftSetDoc('name', name)]);
    },

    setCommentTarget(nodeId) { set({ commentTarget: nodeId }); },

    async refreshComments() {
      const s = get();
      if (!s.projectId) return;
      try {
        const { comments } = await api.projects.comments(s.projectId);
        set({ comments });
      } catch { /* ignore */ }
    },

    async addComment(body, nodeId = null, parentId = null) {
      const s = get();
      if (!s.projectId) return;
      const comment = await api.projects.addComment(s.projectId, { body, screenId: s.activeScreenId, nodeId, parentId });
      set({ comments: [...s.comments.filter((c) => c.id !== comment.comment.id), comment.comment] });
    },

    async resolveComment(commentId, resolved) {
      const s = get();
      if (!s.projectId) return;
      const { comment } = await api.projects.updateComment(s.projectId, commentId, { resolved });
      set({ comments: s.comments.map((c) => (c.id === comment.id ? comment : c)) });
    },

    async deleteComment(commentId) {
      const s = get();
      if (!s.projectId) return;
      await api.projects.deleteComment(s.projectId, commentId);
      set({ comments: s.comments.filter((c) => c.id !== commentId) });
    },

    async refreshAssets() {
      const s = get();
      if (!s.projectId) return;
      try {
        const { assets } = await api.projects.assets(s.projectId);
        set({ assets });
      } catch { /* ignore */ }
    },

    async uploadAsset(file) {
      const s = get();
      if (!s.projectId) return;
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const { asset } = await api.projects.uploadAsset(s.projectId, { name: file.name, mime: file.type || 'application/octet-stream', dataBase64 });
      set({ assets: [...s.assets, asset] });
    },

    async removeAsset(assetId) {
      const s = get();
      if (!s.projectId) return;
      await api.projects.deleteAsset(s.projectId, assetId);
      set({ assets: s.assets.filter((a) => a.id !== assetId) });
    },

    async refreshVersions() {
      const s = get();
      if (!s.projectId) return;
      try {
        const { versions } = await api.projects.versions(s.projectId);
        set({ versions });
      } catch { /* ignore */ }
    },

    async saveVersion(label) {
      const s = get();
      if (!s.projectId) return;
      await api.projects.createVersion(s.projectId, label);
      await get().refreshVersions();
    },

    async restoreVersion(versionId) {
      const s = get();
      if (!s.projectId || !s.state) return;
      const { doc } = await api.projects.restoreVersion(s.projectId, versionId);
      const next = createDocState(normalizeDocument(doc), getSiteId());
      set({
        state: next,
        doc: next.doc,
        version: s.version + 1,
        historyVersion: s.historyVersion + 1,
        selection: [],
        activeScreenId: normalizeDocument(doc).screens[0].id,
      });
    },

    async refreshMembers() {
      const s = get();
      if (!s.projectId) return;
      const { members, presence } = await api.projects.members(s.projectId);
      set({ members: members as never, presence });
    },

    async saveNow() {
      const s = get();
      if (!s.projectId) return;
      if (collab.connected && !pendingOps.length) {
        set({ saveState: 'saved', lastSavedAt: new Date().toISOString() });
        if (s.projectId) clearBackup(s.projectId);
        return;
      }
      if (!pendingOps.length) {
        set({ saveState: collab.connected ? 'saved' : 'offline' });
        return;
      }
      const ops = [...pendingOps];
      pendingOps = [];
      set({ saveState: 'saving', pendingCount: 0 });
      try {
        const result = await api.projects.sync(s.projectId, ops, s.rev);
        set({ rev: result.rev, saveState: 'saved', lastSavedAt: new Date().toISOString() });
        if (s.projectId) clearBackup(s.projectId);
        if (s.projectId && s.doc) void pushThumbnail(s.projectId, s.doc);
      } catch {
        pendingOps = [...ops, ...pendingOps];
        set({ saveState: 'offline', pendingCount: pendingOps.length });
      }
    },

    restoreRecovery() {
      const s = get();
      if (!s.recovery || !s.state) return;
      const restored = s.recovery.doc;
      commit('Restore recovered draft', [draftReplaceDoc(restored)]);
      if (s.projectId) clearBackup(s.projectId);
      set({ recovery: null, activeScreenId: restored.activeScreenId, version: s.version + 1 });
    },

    discardRecovery() {
      const s = get();
      if (s.projectId) clearBackup(s.projectId);
      set({ recovery: null });
    },

    sendCursor(x, y) {
      collab.sendCursor(x, y);
    },

    applyProjectPatch(patch) {
      const s = get();
      if (!s.project) return;
      set({ project: { ...s.project, ...patch } });
    },
  };
});

/** Convenience selectors used by the editor UI. */
export function useActiveScreen(): Screen | null {
  return useEditor((state) => (state.doc ? getActiveScreen(state.doc) : null));
}

export function useSelectedNodes(): NovaNode[] {
  const doc = useEditor((state) => state.doc);
  const selection = useEditor((state) => state.selection);
  if (!doc) return [];
  const screen = getActiveScreen(doc);
  return selection.map((id) => findNode(screen.nodes, id)).filter((node): node is NovaNode => Boolean(node));
}

export function useScreenLayout() {
  const doc = useEditor((state) => state.doc);
  const version = useEditor((state) => state.version);
  return doc ? computeLayout(getActiveScreen(doc)) : null;
}

export function useProjectAssets(projectId: string | null, assets: Asset[]): Record<string, string> {
  if (!projectId) return {};
  const map: Record<string, string> = {};
  for (const asset of assets) map[`asset:${asset.id}`] = assetUrl(projectId, asset.id);
  return map;
}

export function tokensOf(doc: NovaDocument | null): DesignTokens | null {
  return doc?.tokens ?? null;
}

export type { Comment };
