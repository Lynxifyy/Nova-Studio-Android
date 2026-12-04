import type {
  DesignTokens, DeviceSpec, FormatId, NovaDocument, NovaNode, Screen, Shadow, StyleProps, TextProps,
} from './types.js';
import {
  DEVICE_PRESETS, createNode, defaultAnimation, defaultGlass, defaultLayout, defaultStyle, defaultText, defaultTokens,
} from './defaults.js';
import { newId } from './ids.js';
import { createComponentNode } from './registry.js';
import { orderForIndex } from './order.js';

export interface NodeLocation {
  screenId: string;
  parent: NovaNode | null;
  index: number;
  node: NovaNode;
}

export function walkNodes(nodes: NovaNode[], visit: (node: NovaNode, parent: NovaNode | null) => void, parent: NovaNode | null = null): void {
  for (const node of nodes) {
    visit(node, parent);
    walkNodes(node.children, visit, node);
  }
}

export function flattenNodes(nodes: NovaNode[]): NovaNode[] {
  const out: NovaNode[] = [];
  walkNodes(nodes, (n) => out.push(n));
  return out;
}

export function findNode(nodes: NovaNode[], id: string): NovaNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const hit = findNode(node.children, id);
    if (hit) return hit;
  }
  return null;
}

export function findNodeLocation(screen: Screen, id: string): NodeLocation | null {
  const visit = (nodes: NovaNode[], parent: NovaNode | null): NodeLocation | null => {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.id === id) return { screenId: screen.id, parent, index: i, node };
      const hit = visit(node.children, node);
      if (hit) return hit;
    }
    return null;
  };
  return visit(screen.nodes, null);
}

export function findDocumentLocation(doc: NovaDocument, id: string): NodeLocation | null {
  for (const screen of doc.screens) {
    const hit = findNodeLocation(screen, id);
    if (hit) return hit;
  }
  return null;
}

export function ancestorChain(screen: Screen, id: string): NovaNode[] {
  const chain: NovaNode[] = [];
  const visit = (nodes: NovaNode[], trail: NovaNode[]): boolean => {
    for (const node of nodes) {
      if (node.id === id) {
        chain.push(...trail);
        return true;
      }
      if (visit(node.children, [...trail, node])) return true;
    }
    return false;
  };
  visit(screen.nodes, []);
  return chain;
}

export function isAncestor(nodes: NovaNode[], ancestorId: string, descendantId: string): boolean {
  const ancestor = findNode(nodes, ancestorId);
  if (!ancestor) return false;
  return findNode(ancestor.children, descendantId) !== null;
}

export function cloneNode(node: NovaNode, freshIds = true): NovaNode {
  const copy: NovaNode = {
    ...structuredClone(node),
    id: freshIds ? newId(node.type === 'frame' || node.type === 'group' ? 'f' : 'n') : node.id,
  };
  copy.children = node.children.map((child) => cloneNode(child, freshIds));
  return copy;
}

export function cloneNodes(nodes: NovaNode[]): NovaNode[] {
  return nodes.map((n) => cloneNode(n, true));
}

export function getActiveScreen(doc: NovaDocument): Screen {
  return doc.screens.find((s) => s.id === doc.activeScreenId) ?? doc.screens[0];
}

export function defaultDevice(): DeviceSpec {
  return { ...DEVICE_PRESETS[1], safeArea: { ...DEVICE_PRESETS[1].safeArea } };
}

export function createScreen(name: string, width = 393, height = 852, background = '#0b0d11'): Screen {
  return {
    id: newId('scr'),
    order: 'V',
    name,
    width,
    height,
    background,
    nodes: [],
    breakpoints: [
      {
        id: newId('bp'),
        name: 'Tablet',
        minWidth: 720,
        overrides: {},
      },
    ],
  };
}

export function createEmptyDocument(
  name: string,
  format: FormatId = 'json',
  device: DeviceSpec = defaultDevice(),
  now = new Date().toISOString(),
): NovaDocument {
  const screen = createScreen('Screen 1', device.width, device.height);
  return {
    schema: 'nova.document',
    version: 1,
    id: newId('doc'),
    name,
    createdAt: now,
    updatedAt: now,
    format,
    device: { ...device },
    tokens: defaultTokens(),
    screens: [screen],
    activeScreenId: screen.id,
    assets: [],
    components: [],
    meta: {
      description: '',
      tags: [],
      author: '',
      generator: 'Nova Studio',
    },
  };
}

/* ------------------------------------------------------------- Normalizing */

function positive(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function mergeStyle(input: unknown): StyleProps {
  const base = defaultStyle();
  if (!isObj(input)) return base;
  const style: StyleProps = { ...base, ...(input as Partial<StyleProps>) };
  style.effects = { ...base.effects, ...(isObj(input.effects) ? input.effects : {}) };
  style.glass = { ...defaultGlass(), ...(isObj(input.glass) ? input.glass : {}) };
  style.shadows = Array.isArray(input.shadows) ? (input.shadows as StyleProps['shadows']) : [];
  style.radius = typeof input.radius === 'number' || Array.isArray(input.radius) ? (input.radius as StyleProps['radius']) : 0;
  return style;
}

function mergeText(input: unknown): TextProps | undefined {
  if (!isObj(input)) return undefined;
  return { ...defaultText(), ...(input as Partial<TextProps>) };
}

export function normalizeNode(input: unknown, index = 0): NovaNode {
  const raw = isObj(input) ? input : {};
  const type = typeof raw.type === 'string' ? raw.type : 'frame';
  const base = createNode(type as NovaNode['type']);
  const frame = isObj(raw.frame) ? raw.frame : {};
  const node: NovaNode = {
    ...base,
    ...(raw as Partial<NovaNode>),
    id: typeof raw.id === 'string' && raw.id ? raw.id : base.id,
    order: typeof raw.order === 'string' && raw.order ? raw.order : orderForIndex(index),
    name: typeof raw.name === 'string' && raw.name ? raw.name : base.name,
    frame: {
      x: Number(frame.x ?? base.frame.x) || 0,
      y: Number(frame.y ?? base.frame.y) || 0,
      width: positive(Number(frame.width ?? base.frame.width), 1),
      height: positive(Number(frame.height ?? base.frame.height), 1),
    },
    constraints: { ...base.constraints, ...(isObj(raw.constraints) ? raw.constraints : {}) },
    layout: { ...defaultLayout(), ...(isObj(raw.layout) ? raw.layout : {}) },
    style: mergeStyle(raw.style),
    text: mergeText(raw.text),
    icon: isObj(raw.icon) ? { ...base.icon, ...(raw.icon as object) } as NovaNode['icon'] : base.icon,
    props: isObj(raw.props) ? { ...raw.props } : {},
    states: isObj(raw.states) ? (raw.states as NovaNode['states']) : {},
    interactions: Array.isArray(raw.interactions) ? (raw.interactions as NovaNode['interactions']) : [],
    animation: { ...defaultAnimation(), ...(isObj(raw.animation) ? raw.animation : {}) },
    children: Array.isArray(raw.children) ? raw.children.map((c, i) => normalizeNode(c, i)) : [],
    hidden: Boolean(raw.hidden),
    locked: Boolean(raw.locked),
  };
  if (!node.layout.padding) node.layout.padding = { top: 0, right: 0, bottom: 0, left: 0 };
  return node;
}

export function normalizeScreen(input: unknown, fallback: DeviceSpec = defaultDevice(), index = 0): Screen {
  const raw = isObj(input) ? input : {};
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId('scr'),
    order: typeof raw.order === 'string' && raw.order ? raw.order : orderForIndex(index),
    name: typeof raw.name === 'string' && raw.name ? raw.name : 'Screen',
    width: positive(Number(raw.width ?? fallback.width), fallback.width),
    height: positive(Number(raw.height ?? fallback.height), fallback.height),
    background: typeof raw.background === 'string' ? raw.background : '#0b0d11',
    nodes: Array.isArray(raw.nodes) ? raw.nodes.map((n, i) => normalizeNode(n, i)) : [],
    breakpoints: Array.isArray(raw.breakpoints) ? (raw.breakpoints as Screen['breakpoints']) : [],
  };
}

function mergeTokens(input: unknown): DesignTokens {
  const base = defaultTokens();
  if (!isObj(input)) return base;
  return {
    colors: { ...base.colors, ...(isObj(input.colors) ? input.colors : {}) } as Record<string, string>,
    fonts: { ...base.fonts, ...(isObj(input.fonts) ? input.fonts : {}) } as Record<string, string>,
    fontSizes: { ...base.fontSizes, ...(isObj(input.fontSizes) ? input.fontSizes : {}) } as Record<string, number>,
    spacing: { ...base.spacing, ...(isObj(input.spacing) ? input.spacing : {}) } as Record<string, number>,
    radii: { ...base.radii, ...(isObj(input.radii) ? input.radii : {}) } as Record<string, number>,
    shadows: { ...base.shadows, ...(isObj(input.shadows) ? input.shadows : {}) } as Record<string, Shadow[]>,
  };
}

export function normalizeDevice(input: unknown): DeviceSpec {
  const base = defaultDevice();
  if (!isObj(input)) return base;
  const orientation = input.orientation === 'landscape' ? 'landscape' : 'portrait';
  return {
    ...base,
    ...(input as Partial<DeviceSpec>),
    width: Number(input.width ?? base.width) || base.width,
    height: Number(input.height ?? base.height) || base.height,
    dpi: Number(input.dpi ?? base.dpi) || base.dpi,
    pixelRatio: Number(input.pixelRatio ?? base.pixelRatio) || base.pixelRatio,
    displayScale: Number(input.displayScale ?? 1) || 1,
    orientation,
    safeArea: { top: 0, right: 0, bottom: 0, left: 0, ...(isObj(input.safeArea) ? input.safeArea : {}) },
    category: (input.category as DeviceSpec['category']) ?? 'custom',
  };
}

export function normalizeDocument(input: unknown): NovaDocument {
  const raw = isObj(input) ? input : {};
  const device = normalizeDevice(raw.device);
  const screens = Array.isArray(raw.screens) && raw.screens.length
    ? raw.screens.map((s, i) => normalizeScreen(s, device, i))
    : [createScreen('Screen 1', device.width, device.height)];
  const activeScreenId = screens.some((s) => s.id === raw.activeScreenId) ? (raw.activeScreenId as string) : screens[0].id;
  const now = new Date().toISOString();
  // Documents written before text nodes opted out of clipping kept their frame clipped.
  const allowTextOverflow = (nodes: NovaNode[]): void => {
    for (const node of nodes) {
      if (node.type === 'text') node.style.effects.clipContent = false;
      if (node.children.length) allowTextOverflow(node.children);
    }
  };
  screens.forEach((screen) => allowTextOverflow(screen.nodes));
  return {
    schema: 'nova.document',
    version: 1,
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId('doc'),
    name: typeof raw.name === 'string' && raw.name ? raw.name : 'Untitled',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
    format: (typeof raw.format === 'string' ? raw.format : 'json') as FormatId,
    device,
    tokens: mergeTokens(raw.tokens),
    screens,
    activeScreenId,
    assets: Array.isArray(raw.assets) ? (raw.assets as NovaDocument['assets']) : [],
    components: Array.isArray(raw.components) ? (raw.components as NovaDocument['components']) : [],
    meta: {
      description: '',
      tags: [],
      author: '',
      generator: 'Nova Studio',
      ...(isObj(raw.meta) ? raw.meta : {}),
    },
  };
}

/* -------------------------------------------------------------- Templates */

function glassCard(x: number, y: number, w: number, h: number, title: string, body: string): NovaNode {
  const card = createComponentNode('card', { name: title, frame: { x, y, width: w, height: h } });
  card.style = {
    ...defaultStyle(),
    fill: 'rgba(255,255,255,0.06)',
    stroke: 'rgba(255,255,255,0.2)',
    strokeWidth: 1,
    radius: 24,
    glass: { ...defaultGlass(), enabled: true, blur: 30, tintOpacity: 0.08, borderOpacity: 0.22, specular: 0.7 },
    shadows: [
      { x: 0, y: 24, blur: 60, spread: -24, color: 'rgba(0,0,0,0.7)', inset: false },
      { x: 0, y: 1, blur: 0, spread: 0, color: 'rgba(255,255,255,0.14)', inset: true },
    ],
  };
  card.layout = { ...defaultLayout(), mode: 'column', gap: 8, padding: { top: 18, right: 18, bottom: 18, left: 18 } };
  card.text = defaultText(title);
  card.text.fontSize = 16;
  card.text.fontWeight = 600;
  const caption = createComponentNode('text', { name: 'Caption', frame: { x: 0, y: 0, width: 240, height: 40 } });
  caption.text = { ...defaultText(body), fontSize: 13, color: '#a3adbd' };
  caption.style.fill = 'transparent';
  card.children = [caption];
  return card;
}

function heroBackground(): NovaNode {
  const bg = createComponentNode('frame', { name: 'Aurora backdrop', frame: { x: -80, y: -120, width: 560, height: 560 } });
  bg.style = {
    ...defaultStyle(),
    fill: 'transparent',
    gradient: { type: 'radial', angle: 0, stops: [{ color: 'rgba(76,141,255,0.55)', position: 0 }, { color: 'rgba(76,141,255,0)', position: 1 }] },
    effects: { ...defaultStyle().effects, blur: 30, clipContent: false },
  };
  return bg;
}

export function createStarterDocument(name = 'Nova Project', format: FormatId = 'compose'): NovaDocument {
  const doc = createEmptyDocument(name, format);
  const device = doc.device;
  doc.tokens.colors.neon = '#3d8bff';
  const screen = doc.screens[0];
  screen.name = 'Dashboard';
  screen.background = 'linear-gradient(160deg,#0a0d13 0%,#0d1420 55%,#0a0f18 100%)';
  screen.width = device.width;
  screen.height = device.height;

  const bg = heroBackground();
  const nav = createComponentNode('navBar', { name: 'Top app bar', frame: { x: 0, y: 0, width: device.width, height: 64 } });
  nav.props.title = 'Dashboard';
  nav.text = { ...defaultText('Dashboard'), fontSize: 18, fontWeight: 600 };

  const title = createComponentNode('text', { name: 'Headline', frame: { x: 24, y: 92, width: device.width - 48, height: 76 } });
  title.text = { ...defaultText('Design without limits.'), fontSize: 30, fontWeight: 700, lineHeight: 1.15 };
  title.style.fill = 'transparent';

  const subtitle = createComponentNode('text', { name: 'Subhead', frame: { x: 24, y: 176, width: device.width - 48, height: 44 } });
  subtitle.text = { ...defaultText('Compose interfaces, preview every device, ship real code.'), fontSize: 14, color: '#a3adbd', lineHeight: 1.5 };
  subtitle.style.fill = 'transparent';

  const cta = createComponentNode('button', { name: 'Primary CTA', frame: { x: 24, y: 232, width: 200, height: 50 } });
  cta.text = { ...defaultText('Start building'), fontWeight: 600, color: '#08121f', align: 'center' };
  cta.icon = { name: 'arrow-right', size: 18, color: '#08121f', position: 'trailing' };

  const glass1 = glassCard(24, 300, 345, 150, 'Glassmorphism', 'Translucent surfaces with real backdrop blur and specular borders.');
  const glass2 = glassCard(24, 470, 345, 130, 'Every device', 'Phone, tablet and custom resolutions with a live neon outline.');

  screen.nodes = [bg, nav, title, subtitle, cta, glass1, glass2];

  const settings = createScreen('Settings', device.width, device.height);
  settings.background = '#0b0d11';
  const settingsNav = createComponentNode('navBar', { name: 'Top app bar', frame: { x: 0, y: 0, width: device.width, height: 64 } });
  settingsNav.text = { ...defaultText('Settings'), fontSize: 18, fontWeight: 600 };
  const card = createComponentNode('card', { name: 'Preferences', frame: { x: 20, y: 96, width: device.width - 40, height: 260 } });
  card.style.glass = { ...defaultGlass(), enabled: true, blur: 20, tintOpacity: 0.06, borderOpacity: 0.18 };
  card.style.fill = 'rgba(255,255,255,0.05)';
  card.children = [
    createComponentNode('switch', { name: 'Notifications', frame: { x: 0, y: 0, width: 300, height: 32 } }),
    createComponentNode('checkbox', { name: 'Auto-save', frame: { x: 0, y: 48, width: 300, height: 28 } }),
    createComponentNode('slider', { name: 'Interface scale', frame: { x: 0, y: 92, width: 300, height: 40 } }),
  ];
  const back = createComponentNode('button', { name: 'Back', frame: { x: 20, y: 380, width: 120, height: 44 } });
  back.props.variant = 'outlined';
  back.style.fill = 'transparent';
  back.style.stroke = 'rgba(255,255,255,0.2)';
  back.style.strokeWidth = 1;
  back.text = { ...defaultText('Back'), color: '#e6e9ef', align: 'center' };
  back.icon = { name: 'arrow-left', size: 16, color: '#e6e9ef', position: 'leading' };
  back.interactions = [{ id: newId('int'), trigger: 'click', action: { type: 'navigate', screenId: screen.id, transition: 'slide' } }];
  settings.nodes = [settingsNav, card, back];

  cta.interactions = [{ id: newId('int'), trigger: 'click', action: { type: 'navigate', screenId: settings.id, transition: 'slide' } }];

  doc.screens = [screen, settings];
  doc.activeScreenId = screen.id;
  doc.meta.description = 'A starter NOVA project with glass surfaces, navigation and device-aware layout.';
  doc.meta.tags = ['starter', 'glassmorphism'];
  return doc;
}
