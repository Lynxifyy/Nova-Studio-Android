import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createComponentNode, createDocState, createEmptyDocument, findNode, flattenNodes, getActiveScreen, HistoryStack, type NovaDocument,
} from '@nova/core';
import { useEditor } from '../src/store/editor';

vi.mock('../src/lib/collab', () => ({
  collab: {
    connected: false,
    connect: () => undefined,
    close: () => undefined,
    sendOps: () => false,
    sendSelection: () => undefined,
    sendCursor: () => undefined,
    sendEditing: () => undefined,
  },
}));

const fetchMock = vi.fn(async () => new Response(JSON.stringify({ rev: 7, ops: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
vi.stubGlobal('fetch', fetchMock);

function seed(): NovaDocument {
  const doc = createEmptyDocument('Store test');
  const screen = getActiveScreen(doc);
  const a = createComponentNode('frame', { id: 'n_a', name: 'A', frame: { x: 0, y: 0, width: 100, height: 100 } });
  const b = createComponentNode('frame', { id: 'n_b', name: 'B', frame: { x: 40, y: 40, width: 100, height: 100 } });
  a.screenId = screen.id;
  b.screenId = screen.id;
  doc.screens[0].nodes = [a, b];
  return doc;
}

function reset(doc = seed()) {
  useEditor.setState({
    projectId: 'prj_test',
    project: { id: 'prj_test', name: doc.name } as never,
    doc,
    state: createDocState(doc, 'site_test'),
    history: new HistoryStack(50),
    historyVersion: 0,
    selection: [],
    activeScreenId: doc.activeScreenId,
    mode: 'design',
    zoom: 1,
    pan: { x: 0, y: 0 },
    previewDevice: doc.device,
    previewOrientation: 'portrait',
    previewSafeArea: true,
    codeFormat: 'json',
    role: 'owner',
    capabilities: { edit: true, comment: true, invite: true, manage: true, export: true, delete: true },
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
  });
}

describe('editor store document editing', () => {
  beforeEach(() => { reset(); fetchMock.mockClear(); });

  it('adds a component, selects it and can undo/redo the insertion', () => {
    const before = flattenNodes(getActiveScreen(useEditor.getState().doc!).nodes).length;
    useEditor.getState().addComponent('button');
    const state = useEditor.getState();
    const screen = getActiveScreen(state.doc!);
    expect(flattenNodes(screen.nodes)).toHaveLength(before + 1);
    expect(state.selection).toHaveLength(1);
    const created = findNode(screen.nodes, state.selection[0]);
    expect(created?.type).toBe('button');

    state.undo();
    expect(flattenNodes(getActiveScreen(useEditor.getState().doc!).nodes)).toHaveLength(before);
    useEditor.getState().redo();
    expect(flattenNodes(getActiveScreen(useEditor.getState().doc!).nodes)).toHaveLength(before + 1);
  });

  it('deletes a selection and restores it with undo', () => {
    useEditor.getState().select(['n_a']);
    useEditor.getState().deleteSelection();
    expect(findNode(getActiveScreen(useEditor.getState().doc!).nodes, 'n_a')).toBeNull();
    useEditor.getState().undo();
    expect(findNode(getActiveScreen(useEditor.getState().doc!).nodes, 'n_a')).toBeDefined();
  });

  it('duplicates a node with fresh ids and an offset', () => {
    useEditor.getState().select(['n_a']);
    useEditor.getState().duplicateSelection();
    const state = useEditor.getState();
    const nodes = getActiveScreen(state.doc!).nodes;
    expect(nodes).toHaveLength(3);
    expect(state.selection[0]).not.toBe('n_a');
    const copy = findNode(nodes, state.selection[0]);
    expect(copy?.frame.x).toBe(24);
    expect(copy?.frame.y).toBe(24);
  });

  it('moves and resizes through frame and style actions', () => {
    useEditor.getState().select(['n_a']);
    useEditor.getState().moveSelectionBy(12, -8);
    let node = findNode(getActiveScreen(useEditor.getState().doc!).nodes, 'n_a');
    expect(node?.frame).toMatchObject({ x: 12, y: -8 });
    useEditor.getState().setFrameField('width', 240);
    node = findNode(getActiveScreen(useEditor.getState().doc!).nodes, 'n_a');
    expect(node?.frame.width).toBe(240);
    useEditor.getState().setStylePath('fill', '#112233');
    node = findNode(getActiveScreen(useEditor.getState().doc!).nodes, 'n_a');
    expect(node?.style.fill).toBe('#112233');
    useEditor.getState().undo();
    node = findNode(getActiveScreen(useEditor.getState().doc!).nodes, 'n_a');
    expect(node?.style.fill).not.toBe('#112233');
  });

  it('groups and ungroups a multi-selection', () => {
    useEditor.getState().select(['n_a', 'n_b']);
    useEditor.getState().groupSelection();
    const groupId = useEditor.getState().selection[0];
    const group = findNode(getActiveScreen(useEditor.getState().doc!).nodes, groupId);
    expect(group?.type).toBe('group');
    expect(group?.children).toHaveLength(2);
    useEditor.getState().ungroupSelection();
    const nodes = getActiveScreen(useEditor.getState().doc!).nodes;
    expect(findNode(nodes, groupId)).toBeNull();
    expect(findNode(nodes, 'n_a')).toBeDefined();
    expect(findNode(nodes, 'n_b')).toBeDefined();
  });

  it('reorders layers and persists a project name', () => {
    const nodes = getActiveScreen(useEditor.getState().doc!).nodes;
    expect(nodes.map((n) => n.id)).toEqual(['n_a', 'n_b']);
    useEditor.getState().select(['n_a']);
    useEditor.getState().reorderSelection(1);
    expect(getActiveScreen(useEditor.getState().doc!).nodes.map((n) => n.id)).toEqual(['n_b', 'n_a']);
    useEditor.getState().setProjectName('Renamed studio');
    expect(useEditor.getState().doc?.name).toBe('Renamed studio');
  });

  it('autosaves queued operations through the REST fallback', async () => {
    vi.useFakeTimers();
    useEditor.getState().addComponent('text');
    expect(useEditor.getState().saveState).toBe('dirty');
    await vi.advanceTimersByTimeAsync(1600);
    expect(fetchMock).toHaveBeenCalled();
    const syncCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/projects/prj_test/sync')) as unknown as [string, RequestInit];
    expect(syncCall).toBeTruthy();
    expect(syncCall[1].method).toBe('POST');
    expect(useEditor.getState().saveState).toBe('saved');
    vi.useRealTimers();
  });

  it('adds a screen and switches the active screen', () => {
    const before = useEditor.getState().doc!.screens.length;
    useEditor.getState().addScreen('Details');
    const doc = useEditor.getState().doc!;
    expect(doc.screens).toHaveLength(before + 1);
    expect(doc.activeScreenId).toBe(doc.screens.at(-1)!.id);
    expect(doc.screens.at(-1)!.name).toBe('Details');
  });
});
