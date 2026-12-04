import { describe, expect, it } from 'vitest';
import {
  applyDraft, applyDrafts, applyRemote, auditDocument, buildDuplicate, buildGroup, buildReorder, buildUngroup,
  computeLayout, createComponentNode, createDocState, createEmptyDocument, createStarterDocument, draftAddNode,
  draftDeleteNode, draftMoveNode, draftSet, draftSetDoc, draftReplaceDoc, exportWarnings, flattenNodes, generateCode, getAdapter,
  hitTest, importProject, normalizeDocument, orderBetween, selectionBounds, sortChildren, validateDocument,
  buildStandaloneHtml, renderScreenMarkup, GLASS_PRESETS, COMPONENT_LIST, DEVICE_PRESETS,
} from '../index.js';
import type { NovaDocument, NovaNode } from '../index.js';

function freshDoc(): NovaDocument {
  return createEmptyDocument('Test Project', 'json');
}

function addButton(state: ReturnType<typeof createDocState>, screenId: string, name = 'Button'): NovaNode {
  const node = createComponentNode('button', { name, frame: { x: 20, y: 20, width: 120, height: 44 } });
  applyDraft(state, draftAddNode(state, screenId, null, node));
  return node;
}

describe('document model', () => {
  it('creates a document with a screen and tokens', () => {
    const doc = freshDoc();
    expect(doc.schema).toBe('nova.document');
    expect(doc.screens).toHaveLength(1);
    expect(doc.tokens.colors.primary).toMatch(/^#/);
    expect(doc.activeScreenId).toBe(doc.screens[0].id);
  });

  it('round-trips through JSON serialization', () => {
    const doc = createStarterDocument('Round Trip');
    const restored = normalizeDocument(JSON.parse(JSON.stringify(doc)));
    expect(restored.name).toBe('Round Trip');
    expect(restored.screens).toHaveLength(doc.screens.length);
    expect(flattenNodes(restored.screens[0].nodes)).toHaveLength(flattenNodes(doc.screens[0].nodes).length);
  });

  it('repairs corrupted documents instead of throwing', () => {
    const doc = normalizeDocument({
      name: 'Broken',
      screens: [{ name: 'S', width: -10, height: 0, nodes: [{ type: 'button', frame: { width: 0 } }] }],
    });
    expect(doc.screens[0].width).toBeGreaterThan(0);
    expect(doc.screens[0].nodes[0].frame.width).toBeGreaterThan(0);
  });

  it('rejects invalid documents through the schema validator', () => {
    const result = validateDocument({ name: '', screens: [] });
    expect(result.doc).toBeNull();
    expect(result.issues.some((i) => i.level === 'error')).toBe(true);
  });

  it('flags broken navigation targets', () => {
    const doc = freshDoc();
    const button = createComponentNode('button');
    button.interactions = [{ id: 'i1', trigger: 'click', action: { type: 'navigate', screenId: 'missing' } }];
    doc.screens[0].nodes.push(button);
    const issues = auditDocument(doc);
    expect(issues.some((i) => i.code === 'interaction.broken-navigate')).toBe(true);
  });
});

describe('layout engine', () => {
  it('lays out absolute children with constraints', () => {
    const doc = freshDoc();
    const screen = doc.screens[0];
    const node = createComponentNode('button', { frame: { x: 10, y: 10, width: 100, height: 40 } });
    node.constraints = { horizontal: 'right', vertical: 'bottom' };
    screen.nodes.push(node);
    const base = computeLayout(screen);
    const resized = computeLayout(screen, { width: screen.width + 100, height: screen.height + 50 });
    const a = base.rects.get(node.id)!;
    const b = resized.rects.get(node.id)!;
    expect(b.x - a.x).toBeCloseTo(100);
    expect(b.y - a.y).toBeCloseTo(50);
  });

  it('flows children in a column with gap and padding', () => {
    const doc = freshDoc();
    const screen = doc.screens[0];
    const column = createComponentNode('frame', { frame: { x: 0, y: 0, width: 300, height: 300 } });
    column.layout = { ...column.layout, mode: 'column', gap: 10, padding: { top: 8, right: 8, bottom: 8, left: 8 } };
    const a = createComponentNode('text', { frame: { x: 0, y: 0, width: 100, height: 20 } });
    const b = createComponentNode('text', { frame: { x: 0, y: 0, width: 100, height: 20 } });
    column.children = [a, b];
    screen.nodes.push(column);
    const result = computeLayout(screen);
    expect(result.rects.get(a.id)!.y).toBe(8);
    expect(result.rects.get(b.id)!.y).toBe(38);
  });

  it('applies breakpoint overrides for wider viewports', () => {
    const doc = freshDoc();
    const screen = doc.screens[0];
    const node = createComponentNode('text', { frame: { x: 10, y: 10, width: 100, height: 20 } });
    screen.nodes.push(node);
    screen.breakpoints = [{ id: 'bp', name: 'Tablet', minWidth: 700, overrides: { [node.id]: { frame: { width: 200 } } } }];
    expect(computeLayout(screen, { width: 400 }).rects.get(node.id)!.width).toBe(100);
    expect(computeLayout(screen, { width: 800 }).rects.get(node.id)!.width).toBe(200);
  });

  it('hit-tests the deepest node under a point', () => {
    const doc = freshDoc();
    const screen = doc.screens[0];
    const card = createComponentNode('card', { frame: { x: 0, y: 0, width: 300, height: 200 } });
    const button = createComponentNode('button', { frame: { x: 20, y: 20, width: 100, height: 40 } });
    card.children = [button];
    screen.nodes.push(card);
    const result = computeLayout(screen);
    expect(hitTest(result, 50, 30)?.id).toBe(button.id);
    expect(hitTest(result, 250, 150)?.id).toBe(card.id);
    expect(hitTest(result, 900, 900)).toBeNull();
  });

  it('computes selection bounds', () => {
    const doc = freshDoc();
    const screen = doc.screens[0];
    const a = createComponentNode('text', { frame: { x: 10, y: 10, width: 20, height: 20 } });
    const b = createComponentNode('text', { frame: { x: 100, y: 50, width: 20, height: 20 } });
    screen.nodes.push(a, b);
    const result = computeLayout(screen);
    const bounds = selectionBounds(result, [a.id, b.id])!;
    expect(bounds).toEqual({ x: 10, y: 10, width: 110, height: 60 });
  });
});

describe('fractional ordering', () => {
  it('produces keys strictly between neighbours', () => {
    const first = orderBetween();
    const mid = orderBetween(first, undefined);
    const between = orderBetween(first, mid);
    expect(first < between).toBe(true);
    expect(between < mid).toBe(true);
  });

  it('can insert before the smallest existing key', () => {
    const head = orderBetween(undefined, '0');
    expect(head < '0').toBe(true);
    const between = orderBetween('V', 'V0');
    expect('V' < between).toBe(true);
    expect(between < 'V0').toBe(true);
  });

  it('keeps repeated midpoint inserts strictly ordered', () => {
    let before = orderBetween();
    let after = orderBetween(before, undefined);
    for (let i = 0; i < 200; i++) {
      const next = orderBetween(before, after);
      expect(before < next).toBe(true);
      expect(next < after).toBe(true);
      before = next;
    }
  });
});

describe('operations and undo', () => {
  it('does not resurrect a deleted node from a stale add', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-a');
    const screenId = doc.screens[0].id;
    const node = createComponentNode('text', { name: 'Ghost' });
    const add = { k: 'node.add', id: node.id, screenId, parentId: null, node, clock: { l: 5, s: 'a' } } as const;
    applyRemote(state, add);
    applyRemote(state, { k: 'node.del', id: node.id, clock: { l: 6, s: 'b' } });
    applyRemote(state, add);
    expect(flattenNodes(doc.screens[0].nodes).some((n) => n.id === node.id)).toBe(false);
  });

  it('adds, edits, moves and deletes nodes with invertible ops', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-a');
    const screenId = doc.screens[0].id;
    const node = createComponentNode('text', { name: 'Headline' });
    const add = applyDraft(state, draftAddNode(state, screenId, null, node));
    expect(flattenNodes(doc.screens[0].nodes).some((n) => n.id === node.id)).toBe(true);

    const set = applyDraft(state, draftSet(node.id, 'text.value', 'Hello'));
    expect(flattenNodes(doc.screens[0].nodes).find((n) => n.id === node.id)?.text?.value).toBe('Hello');

    applyDraft(state, draftMoveNode(state, node.id, null, 0));
    const del = applyDraft(state, draftDeleteNode(node.id));
    expect(flattenNodes(doc.screens[0].nodes).some((n) => n.id === node.id)).toBe(false);

    applyDrafts(state, del.inverse);
    expect(flattenNodes(doc.screens[0].nodes).some((n) => n.id === node.id)).toBe(true);
    applyDrafts(state, add.inverse);
    expect(flattenNodes(doc.screens[0].nodes).some((n) => n.id === node.id)).toBe(false);
    expect(set.inverse[0].k).toBe('node.set');
  });

  it('undoes a property change to its previous value', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-a');
    const node = addButton(state, doc.screens[0].id);
    const change = applyDraft(state, draftSet(node.id, 'style.fill', '#ff0000'));
    expect(flattenNodes(doc.screens[0].nodes).find((n) => n.id === node.id)?.style.fill).toBe('#ff0000');
    applyDrafts(state, change.inverse);
    expect(flattenNodes(doc.screens[0].nodes).find((n) => n.id === node.id)?.style.fill).toBe('#4c8dff');
  });

  it('duplicates nodes with fresh ids and offset frames', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-a');
    const screenId = doc.screens[0].id;
    const node = addButton(state, screenId);
    applyDrafts(state, buildDuplicate(state, screenId, [node.id]));
    const nodes = flattenNodes(doc.screens[0].nodes);
    expect(nodes).toHaveLength(2);
    expect(nodes[1].id).not.toBe(nodes[0].id);
    expect(nodes[1].frame.x).toBe(nodes[0].frame.x + 24);
  });

  it('groups and ungroups nodes preserving absolute position', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-a');
    const screenId = doc.screens[0].id;
    const a = createComponentNode('text', { frame: { x: 40, y: 60, width: 100, height: 20 } });
    const b = createComponentNode('text', { frame: { x: 200, y: 60, width: 100, height: 20 } });
    applyDraft(state, draftAddNode(state, screenId, null, a));
    applyDraft(state, draftAddNode(state, screenId, null, b));
    const group = buildGroup(state, screenId, [a.id, b.id])!;
    applyDrafts(state, group.drafts);
    const groupNode = flattenNodes(doc.screens[0].nodes).find((n) => n.id === group.groupId)!;
    expect(groupNode.children).toHaveLength(2);
    expect(groupNode.frame).toEqual({ x: 40, y: 60, width: 260, height: 20 });
    expect(computeLayout(doc.screens[0]).rects.get(a.id)!.x).toBe(40);

    applyDrafts(state, buildUngroup(state, group.groupId));
    const nodes = flattenNodes(doc.screens[0].nodes);
    expect(nodes.some((n) => n.id === group.groupId)).toBe(false);
    expect(computeLayout(doc.screens[0]).rects.get(a.id)!.x).toBe(40);
  });

  it('reorders siblings', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-a');
    const screenId = doc.screens[0].id;
    const a = addButton(state, screenId, 'A');
    const b = addButton(state, screenId, 'B');
    applyDraft(state, buildReorder(state, b.id, -1)!);
    const order = sortChildren(doc.screens[0].nodes).map((n) => n.name);
    expect(order).toEqual(['B', 'A']);
    expect(a.id).not.toBe(b.id);
  });

  it('keeps child arrays sorted after adds', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-a');
    const screenId = doc.screens[0].id;
    addButton(state, screenId, 'A');
    addButton(state, screenId, 'B');
    const orders = doc.screens[0].nodes.map((n) => n.order);
    expect([...orders].sort()).toEqual(orders);
  });
});

describe('CRDT convergence', () => {
  it('converges when two sites edit different properties', () => {
    const doc = freshDoc();
    const screenId = doc.screens[0].id;
    const node = createComponentNode('text');
    const s1 = createDocState(normalizeDocument(doc), 'site-1');
    const s2 = createDocState(normalizeDocument(doc), 'site-2');
    applyDraft(s1, draftAddNode(s1, screenId, null, node));
    applyDraft(s2, draftAddNode(s2, screenId, null, node));

    const op1 = applyDraft(s1, draftSet(node.id, 'style.fill', '#111111')).op;
    const op2 = applyDraft(s2, draftSet(node.id, 'text.value', 'Remote')).op;
    applyRemote(s2, op1);
    applyRemote(s1, op2);

    const n1 = flattenNodes(s1.doc.screens[0].nodes)[0];
    const n2 = flattenNodes(s2.doc.screens[0].nodes)[0];
    expect(n1.style.fill).toBe(n2.style.fill);
    expect(n1.text?.value).toBe(n2.text?.value);
    expect(n1.style.fill).toBe('#111111');
    expect(n1.text?.value).toBe('Remote');
  });

  it('resolves concurrent writes to the same property deterministically', () => {
    const doc = freshDoc();
    const screenId = doc.screens[0].id;
    const node = createComponentNode('text');
    const s1 = createDocState(normalizeDocument(doc), 'site-1');
    const s2 = createDocState(normalizeDocument(doc), 'site-2');
    applyDraft(s1, draftAddNode(s1, screenId, null, node));
    applyDraft(s2, draftAddNode(s2, screenId, null, node));
    const op1 = applyDraft(s1, draftSet(node.id, 'style.fill', '#aaaaaa')).op;
    const op2 = applyDraft(s2, draftSet(node.id, 'style.fill', '#bbbbbb')).op;
    applyRemote(s1, op2);
    applyRemote(s2, op1);
    const a = flattenNodes(s1.doc.screens[0].nodes)[0].style.fill;
    const b = flattenNodes(s2.doc.screens[0].nodes)[0].style.fill;
    expect(a).toBe(b);
  });

  it('ignores stale writes that arrive late', () => {
    const doc = freshDoc();
    const screenId = doc.screens[0].id;
    const node = createComponentNode('text');
    const state = createDocState(doc, 'site-1');
    applyDraft(state, draftAddNode(state, screenId, null, node));
    const newer = applyDraft(state, draftSet(node.id, 'style.fill', '#00ff00')).op;
    const older = { ...newer, value: '#ff0000', clock: { l: newer.clock.l - 1, s: newer.clock.s } };
    applyRemote(state, older);
    expect(flattenNodes(doc.screens[0].nodes)[0].style.fill).toBe('#00ff00');
  });

  it('propagates doc-level changes (tokens, device)', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-1');
    applyDraft(state, draftSetDoc('tokens.colors.primary', '#ff00aa'));
    applyDraft(state, draftSetDoc('device.width', 500));
    expect(doc.tokens.colors.primary).toBe('#ff00aa');
    expect(doc.device.width).toBe(500);
  });

  it('replaces the whole document with an invertible op', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-1');
    const replacement = createEmptyDocument('Replacement', 'html');
    const applied = applyDraft(state, draftReplaceDoc(replacement));
    expect(state.doc.name).toBe('Replacement');
    expect(state.doc.format).toBe('html');
    applyDrafts(state, applied.inverse);
    expect(state.doc.name).toBe('Test Project');
  });

  it('rejects unsafe paths', () => {
    const doc = freshDoc();
    const state = createDocState(doc, 'site-1');
    const node = addButton(state, doc.screens[0].id);
    expect(() => applyDraft(state, draftSet(node.id, '__proto__.polluted', true))).toThrow();
  });
});

describe('component registry', () => {
  it('ships a broad library across all categories', () => {
    expect(COMPONENT_LIST.length).toBeGreaterThanOrEqual(35);
    const categories = new Set(COMPONENT_LIST.map((c) => c.category));
    for (const category of ['Layout', 'Basic', 'Input', 'Navigation', 'Surfaces', 'Advanced']) {
      expect(categories.has(category as never)).toBe(true);
    }
  });

  it('creates every registered component with valid defaults', () => {
    for (const spec of COMPONENT_LIST) {
      const node = createComponentNode(spec.type);
      expect(node.type).toBe(spec.type);
      expect(node.frame.width).toBeGreaterThan(0);
      expect(node.frame.height).toBeGreaterThan(0);
      expect(node.style.effects).toBeDefined();
    }
  });

  it('exposes glassmorphism presets', () => {
    expect(GLASS_PRESETS.length).toBeGreaterThanOrEqual(5);
    expect(GLASS_PRESETS.every((p) => p.glass.enabled)).toBe(true);
  });

  it('exposes phone and tablet presets', () => {
    expect(DEVICE_PRESETS.some((d) => d.category === 'phone')).toBe(true);
    expect(DEVICE_PRESETS.some((d) => d.category === 'tablet')).toBe(true);
  });
});

describe('format adapters', () => {
  const doc = createStarterDocument('Adapter Test', 'compose');

  it('generates JSON files that import losslessly', () => {
    const files = generateCode(doc, 'json');
    const imported = importProject(files);
    expect(imported.approximate).toBe(false);
    expect(imported.doc.screens).toHaveLength(doc.screens.length);
  });

  it('generates runnable HTML with interactions', () => {
    const files = generateCode(doc, 'html');
    const index = files.find((f) => f.path === 'src/index.html')!;
    expect(typeof index.content).toBe('string');
    expect(index.content as string).toContain('<html');
    expect(index.content as string).toContain('nv-screen');
    expect(index.content as string).toContain('novaRuntime');
    expect(files.some((f) => f.path.startsWith('screens/'))).toBe(true);
    expect(files.some((f) => f.path === 'styles/nova.css')).toBe(true);
  });

  it('generates Compose sources with a project skeleton', () => {
    const files = generateCode(doc, 'compose');
    const screen = files.find((f) => f.path.includes('/ui/screens/'))!;
    expect(screen.content).toContain('@Composable');
    expect(screen.content).toContain('fun DashboardScreen');
    expect(screen.content).toContain('import androidx.compose.material3.*');
    expect(files.some((f) => f.path.endsWith('MainActivity.kt'))).toBe(true);
    expect(files.some((f) => f.path === 'configuration/build.gradle.kts')).toBe(true);
  });

  it('generates Android XML layouts and drawables', () => {
    const files = generateCode(doc, 'androidXml');
    expect(files.some((f) => f.path.endsWith('.xml') && f.path.includes('/layout/'))).toBe(true);
    expect(files.some((f) => f.path.includes('/drawable/'))).toBe(true);
    expect(files.some((f) => f.path.endsWith('colors.xml'))).toBe(true);
  });

  it('generates ImGui C++ with build files', () => {
    const files = generateCode(doc, 'imgui');
    expect(files.some((f) => f.path.endsWith('NovaScreens.cpp'))).toBe(true);
    expect(files.some((f) => f.path === 'CMakeLists.txt')).toBe(true);
    expect(files.find((f) => f.path.endsWith('NovaScreens.cpp'))!.content).toContain('AddRectFilled');
  });

  it('generates SVG for each screen', () => {
    const files = generateCode(doc, 'svg');
    expect(files).toHaveLength(doc.screens.length);
    expect(files[0].content).toContain('<svg');
  });

  it('generates Material 3 tokens and native Android structure', () => {
    const m3 = generateCode(doc, 'material3');
    expect(m3.some((f) => f.path.endsWith('Theme.kt'))).toBe(true);
    const native = generateCode(doc, 'androidNative');
    expect(native.some((f) => f.path.endsWith('AndroidManifest.xml'))).toBe(true);
    expect(native.some((f) => f.path.endsWith('MainActivity.kt'))).toBe(true);
  });

  it('reports format limitations before export', () => {
    const warnings = exportWarnings(doc, 'imgui');
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings.some((w) => w.message.toLowerCase().includes('blur'))).toBe(true);
  });

  it('exposes adapter metadata for every supported format', () => {
    for (const format of ['json', 'html', 'css', 'javascript', 'compose', 'androidXml', 'androidNative', 'material3', 'imgui', 'svg'] as const) {
      const adapter = getAdapter(format);
      expect(adapter.id).toBe(format);
      expect(adapter.label.length).toBeGreaterThan(0);
    }
  });
});

describe('shared renderer', () => {
  it('renders markup and a standalone document', () => {
    const doc = createStarterDocument('Render Test');
    const markup = renderScreenMarkup(doc.screens[0], doc.tokens, { mode: 'editor' });
    expect(markup).toContain('data-screen-id');
    expect(markup).toContain('nv-button');
    const html = buildStandaloneHtml({ doc, width: doc.device.width, height: doc.device.height, mode: 'test' });
    expect(html).toContain('novaRuntime');
    expect(html).toContain('data-mode="test"');
  });

  it('escapes user content', () => {
    const doc = freshDoc();
    const node = createComponentNode('text');
    node.text!.value = '<script>alert(1)</script>';
    doc.screens[0].nodes.push(node);
    const markup = renderScreenMarkup(doc.screens[0], doc.tokens, { mode: 'preview' });
    expect(markup).not.toContain('<script>alert(1)</script>');
    expect(markup).toContain('&lt;script&gt;');
  });

  it('does not allow style or selector injection from imported nodes', () => {
    const doc = freshDoc();
    const node = createComponentNode('text');
    node.id = 'safe";}</style><script>alert(2)</script>';
    node.style.fill = 'red;}</style><script>alert(3)</script>';
    node.states = { hover: { style: { fill: 'blue' } } };
    doc.screens[0].nodes.push(node);
    const markup = renderScreenMarkup(doc.screens[0], doc.tokens, { mode: 'preview' });
    expect(markup).not.toContain('<script>alert(2)</script>');
    expect(markup).not.toContain('<script>alert(3)</script>');
    expect(markup).not.toContain('safe";}');
  });
});
