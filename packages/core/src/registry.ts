import type { NovaNode, NodeType, LayoutProps, StyleProps, TextProps } from './types.js';
import {
  defaultAnimation, defaultGlass, defaultIcon, defaultLayout, defaultStyle, defaultText, createNode,
} from './defaults.js';

export type ComponentCategory = 'Layout' | 'Basic' | 'Input' | 'Navigation' | 'Surfaces' | 'Advanced';

export type PropKind = 'text' | 'textarea' | 'number' | 'boolean' | 'color' | 'select' | 'options' | 'screen' | 'node' | 'script';

export interface PropSpec {
  key: string;
  label: string;
  kind: PropKind;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
}

export interface ComponentSpec {
  type: NodeType;
  label: string;
  category: ComponentCategory;
  icon: string;
  description: string;
  supportsText: boolean;
  supportsIcon: boolean;
  supportsChildren: boolean;
  /** Runtime input kind used by test mode. */
  input: 'none' | 'text' | 'checkbox' | 'radio' | 'switch' | 'slider' | 'select' | 'date' | 'time';
  props: PropSpec[];
  create: (overrides?: Partial<NovaNode>) => NovaNode;
}

const layout = (mode: LayoutProps['mode'], extra: Partial<LayoutProps> = {}): LayoutProps => ({
  ...defaultLayout(), mode, ...extra,
});

const text = (value: string, extra: Partial<TextProps> = {}): TextProps => ({ ...defaultText(value), ...extra });

function node(
  type: NodeType, label: string, icon: string, description: string,
  frame: Partial<NovaNode['frame']>, style: StyleProps, extra: Partial<NovaNode> = {},
): NovaNode {
  return createNode(type, {
    name: label,
    frame: { x: 40, y: 40, width: 200, height: 48, ...frame },
    style,
    animation: defaultAnimation(),
    ...extra,
  });
}

export const COMPONENT_REGISTRY: Record<string, ComponentSpec> = {};
export const COMPONENT_LIST: ComponentSpec[] = [];

function register(spec: ComponentSpec) {
  COMPONENT_REGISTRY[spec.type] = spec;
  COMPONENT_LIST.push(spec);
}

/* ------------------------------------------------------------------ Layout */

register({
  type: 'frame', label: 'Frame', category: 'Layout', icon: 'Square',
  description: 'A free-form container for any content.',
  supportsText: false, supportsIcon: false, supportsChildren: true, input: 'none', props: [],
  create: (o) => node('frame', 'Frame', 'Square', 'Container', { width: 320, height: 220 },
    { ...defaultStyle(), fill: 'rgba(255,255,255,0.03)', stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1, radius: 20 }, o),
});

register({
  type: 'group', label: 'Group', category: 'Layout', icon: 'Group',
  description: 'Logical grouping of elements that moves together.',
  supportsText: false, supportsIcon: false, supportsChildren: true, input: 'none', props: [],
  create: (o) => node('group', 'Group', 'Group', 'Group', { width: 240, height: 160 },
    { ...defaultStyle(), fill: 'transparent', stroke: 'transparent' }, o),
});

/* ------------------------------------------------------------------- Basic */

register({
  type: 'button', label: 'Button', category: 'Basic', icon: 'RectangleHorizontal',
  description: 'Interactive action trigger with full state support.',
  supportsText: true, supportsIcon: true, supportsChildren: false, input: 'none',
  props: [
    { key: 'variant', label: 'Variant', kind: 'select', options: [
      { value: 'filled', label: 'Filled' }, { value: 'tonal', label: 'Tonal' },
      { value: 'outlined', label: 'Outlined' }, { value: 'text', label: 'Text' }, { value: 'glass', label: 'Glass' },
    ] },
    { key: 'loading', label: 'Loading state', kind: 'boolean' },
  ],
  create: (o) => {
    const n = node('button', 'Button', 'RectangleHorizontal', 'Button', { width: 180, height: 48 },
      { ...defaultStyle(), fill: '#4c8dff', radius: 14, strokeWidth: 0, shadows: [{ x: 0, y: 6, blur: 20, spread: -6, color: 'rgba(76,141,255,0.65)', inset: false }] }, o);
    n.text = text('Continue', { color: '#08121f', fontWeight: 600, fontSize: 15, align: 'center' });
    n.icon = defaultIcon('arrow-right');
    n.icon.position = 'trailing';
    n.icon.color = '#08121f';
    n.props = { variant: 'filled', loading: false };
    n.states = {
      hover: { style: { fill: '#66a0ff' } },
      pressed: { style: { fill: '#3a7ae8' }, scale: 0.98 },
      focus: { style: { stroke: '#a8c8ff', strokeWidth: 2 } },
      disabled: { opacity: 0.45 },
    };
    n.layout = layout('row', { justify: 'center', align: 'center', gap: 8 });
    return n;
  },
});

register({
  type: 'text', label: 'Text', category: 'Basic', icon: 'Type',
  description: 'Typography block with full text styling.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'none', props: [],
  create: (o) => {
    const n = node('text', 'Text', 'Type', 'Text', { width: 240, height: 28 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.text = text('Nova Studio');
    return n;
  },
});

register({
  type: 'image', label: 'Image', category: 'Basic', icon: 'Image',
  description: 'Asset or URL-backed image with fit and radius controls.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [
    { key: 'src', label: 'Source (asset or URL)', kind: 'text', placeholder: 'https://… or asset id' },
    { key: 'fit', label: 'Fit', kind: 'select', options: [
      { value: 'cover', label: 'Cover' }, { value: 'contain', label: 'Contain' },
      { value: 'fill', label: 'Fill' }, { value: 'none', label: 'None' },
    ] },
    { key: 'alt', label: 'Alt text', kind: 'text' },
  ],
  create: (o) => {
    const n = node('image', 'Image', 'Image', 'Image', { width: 280, height: 180 },
      { ...defaultStyle(), fill: 'rgba(255,255,255,0.05)', radius: 16, stroke: 'rgba(255,255,255,0.12)', strokeWidth: 1 }, o);
    n.props = { src: '', fit: 'cover', alt: 'Image' };
    return n;
  },
});

register({
  type: 'icon', label: 'Icon', category: 'Basic', icon: 'Star',
  description: 'Vector icon from the built-in Lucide set.',
  supportsText: false, supportsIcon: true, supportsChildren: false, input: 'none', props: [],
  create: (o) => {
    const n = node('icon', 'Icon', 'Star', 'Icon', { width: 32, height: 32 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.icon = { ...defaultIcon('sparkles'), size: 28, position: 'only', color: '#8ab4ff' };
    return n;
  },
});

register({
  type: 'divider', label: 'Divider', category: 'Basic', icon: 'Minus',
  description: 'Horizontal or vertical separator.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'orientation', label: 'Orientation', kind: 'select', options: [
    { value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' },
  ] }],
  create: (o) => {
    const n = node('divider', 'Divider', 'Minus', 'Divider', { width: 240, height: 1 },
      { ...defaultStyle(), fill: 'rgba(255,255,255,0.14)' }, o);
    n.props = { orientation: 'horizontal' };
    return n;
  },
});

register({
  type: 'spacer', label: 'Spacer', category: 'Basic', icon: 'MoveVertical',
  description: 'Empty space that expands inside flex layouts.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none', props: [],
  create: (o) => node('spacer', 'Spacer', 'MoveVertical', 'Spacer', { width: 24, height: 24 },
    { ...defaultStyle(), fill: 'transparent' }, o),
});

/* ------------------------------------------------------------------- Input */

register({
  type: 'textField', label: 'Text field', category: 'Input', icon: 'TextCursorInput',
  description: 'Single-line input with label, placeholder and helper text.',
  supportsText: true, supportsIcon: true, supportsChildren: false, input: 'text',
  props: [
    { key: 'placeholder', label: 'Placeholder', kind: 'text' },
    { key: 'helper', label: 'Helper text', kind: 'text' },
    { key: 'value', label: 'Value', kind: 'text' },
    { key: 'multiline', label: 'Multiline', kind: 'boolean' },
  ],
  create: (o) => {
    const n = node('textField', 'Text field', 'TextCursorInput', 'Text field', { width: 300, height: 56 },
      { ...defaultStyle(), fill: '#171b22', stroke: '#2c3442', strokeWidth: 1, radius: 14 }, o);
    n.text = text('Email address', { fontSize: 14, color: '#8d97a6' });
    n.props = { placeholder: 'you@example.com', helper: '', value: '', multiline: false };
    n.states = { focus: { style: { stroke: '#4c8dff', strokeWidth: 2 } } };
    return n;
  },
});

register({
  type: 'searchField', label: 'Search', category: 'Input', icon: 'Search',
  description: 'Search input with leading icon.',
  supportsText: true, supportsIcon: true, supportsChildren: false, input: 'text',
  props: [{ key: 'placeholder', label: 'Placeholder', kind: 'text' }, { key: 'value', label: 'Value', kind: 'text' }],
  create: (o) => {
    const n = node('searchField', 'Search', 'Search', 'Search', { width: 300, height: 44 },
      { ...defaultStyle(), fill: 'rgba(255,255,255,0.06)', stroke: 'rgba(255,255,255,0.1)', strokeWidth: 1, radius: 999 }, o);
    n.text = text('Search projects', { fontSize: 14, color: '#8d97a6' });
    n.icon = { ...defaultIcon('search'), size: 18, color: '#8d97a6', position: 'leading' };
    n.props = { placeholder: 'Search', value: '' };
    n.layout = layout('row', { align: 'center', gap: 10, padding: { top: 0, bottom: 0, left: 14, right: 14 } });
    return n;
  },
});

register({
  type: 'checkbox', label: 'Checkbox', category: 'Input', icon: 'CheckSquare',
  description: 'Binary selection control with label.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'checkbox',
  props: [{ key: 'checked', label: 'Checked', kind: 'boolean' }, { key: 'label', label: 'Label', kind: 'text' }],
  create: (o) => {
    const n = node('checkbox', 'Checkbox', 'CheckSquare', 'Checkbox', { width: 180, height: 28 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.text = text('Remember me', { fontSize: 14 });
    n.props = { checked: true, label: 'Remember me' };
    n.layout = layout('row', { align: 'center', gap: 10 });
    return n;
  },
});

register({
  type: 'radio', label: 'Radio', category: 'Input', icon: 'CircleDot',
  description: 'Single choice from a group.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'radio',
  props: [{ key: 'checked', label: 'Selected', kind: 'boolean' }, { key: 'group', label: 'Group', kind: 'text' }, { key: 'label', label: 'Label', kind: 'text' }],
  create: (o) => {
    const n = node('radio', 'Radio', 'CircleDot', 'Radio', { width: 180, height: 28 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.text = text('Option A', { fontSize: 14 });
    n.props = { checked: false, group: 'group-1', label: 'Option A' };
    n.layout = layout('row', { align: 'center', gap: 10 });
    return n;
  },
});

register({
  type: 'switch', label: 'Switch', category: 'Input', icon: 'ToggleRight',
  description: 'Toggle switch with animated thumb.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'switch',
  props: [{ key: 'checked', label: 'On', kind: 'boolean' }, { key: 'label', label: 'Label', kind: 'text' }],
  create: (o) => {
    const n = node('switch', 'Switch', 'ToggleRight', 'Switch', { width: 220, height: 32 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.text = text('Enable notifications', { fontSize: 14 });
    n.props = { checked: true, label: 'Enable notifications' };
    n.layout = layout('row', { align: 'center', gap: 12, justify: 'spaceBetween' });
    return n;
  },
});

register({
  type: 'slider', label: 'Slider', category: 'Input', icon: 'SlidersHorizontal',
  description: 'Continuous value selection.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'slider',
  props: [
    { key: 'min', label: 'Min', kind: 'number' }, { key: 'max', label: 'Max', kind: 'number' },
    { key: 'step', label: 'Step', kind: 'number' }, { key: 'value', label: 'Value', kind: 'number' },
  ],
  create: (o) => {
    const n = node('slider', 'Slider', 'SlidersHorizontal', 'Slider', { width: 280, height: 32 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.text = text('Volume', { fontSize: 13, color: '#a3adbd' });
    n.props = { min: 0, max: 100, step: 1, value: 64 };
    return n;
  },
});

register({
  type: 'dropdown', label: 'Dropdown', category: 'Input', icon: 'ChevronDown',
  description: 'Select control with an option menu.',
  supportsText: true, supportsIcon: true, supportsChildren: false, input: 'select',
  props: [
    { key: 'options', label: 'Options (comma separated)', kind: 'options' },
    { key: 'value', label: 'Selected value', kind: 'text' },
    { key: 'placeholder', label: 'Placeholder', kind: 'text' },
  ],
  create: (o) => {
    const n = node('dropdown', 'Dropdown', 'ChevronDown', 'Dropdown', { width: 260, height: 48 },
      { ...defaultStyle(), fill: '#171b22', stroke: '#2c3442', strokeWidth: 1, radius: 12 }, o);
    n.text = text('Material Design 3', { fontSize: 14 });
    n.icon = { ...defaultIcon('chevron-down'), size: 18, position: 'trailing', color: '#a3adbd' };
    n.props = { options: ['Material Design 3', 'HTML / CSS', 'Jetpack Compose', 'Dear ImGui'], value: 'Material Design 3', placeholder: 'Select…' };
    n.layout = layout('row', { align: 'center', justify: 'spaceBetween', padding: { top: 0, right: 14, bottom: 0, left: 14 } });
    return n;
  },
});

register({
  type: 'datePicker', label: 'Date picker', category: 'Input', icon: 'Calendar',
  description: 'Date selection field.',
  supportsText: true, supportsIcon: true, supportsChildren: false, input: 'date',
  props: [{ key: 'value', label: 'Value', kind: 'text' }, { key: 'placeholder', label: 'Placeholder', kind: 'text' }],
  create: (o) => {
    const n = node('datePicker', 'Date picker', 'Calendar', 'Date picker', { width: 260, height: 48 },
      { ...defaultStyle(), fill: '#171b22', stroke: '#2c3442', strokeWidth: 1, radius: 12 }, o);
    n.text = text('Select date', { fontSize: 14, color: '#8d97a6' });
    n.icon = { ...defaultIcon('calendar'), size: 18, position: 'trailing', color: '#a3adbd' };
    n.props = { value: '', placeholder: 'Select date' };
    n.layout = layout('row', { align: 'center', justify: 'spaceBetween', padding: { top: 0, right: 14, bottom: 0, left: 14 } });
    return n;
  },
});

register({
  type: 'timePicker', label: 'Time picker', category: 'Input', icon: 'Clock',
  description: 'Time selection field.',
  supportsText: true, supportsIcon: true, supportsChildren: false, input: 'time',
  props: [{ key: 'value', label: 'Value', kind: 'text' }, { key: 'placeholder', label: 'Placeholder', kind: 'text' }],
  create: (o) => {
    const n = node('timePicker', 'Time picker', 'Clock', 'Time picker', { width: 260, height: 48 },
      { ...defaultStyle(), fill: '#171b22', stroke: '#2c3442', strokeWidth: 1, radius: 12 }, o);
    n.text = text('09:30', { fontSize: 14 });
    n.icon = { ...defaultIcon('clock'), size: 18, position: 'trailing', color: '#a3adbd' };
    n.props = { value: '09:30', placeholder: 'Select time' };
    n.layout = layout('row', { align: 'center', justify: 'spaceBetween', padding: { top: 0, right: 14, bottom: 0, left: 14 } });
    return n;
  },
});

/* -------------------------------------------------------------- Navigation */

register({
  type: 'navBar', label: 'Top app bar', category: 'Navigation', icon: 'PanelTop',
  description: 'Material 3 top app bar with title and actions.',
  supportsText: true, supportsIcon: true, supportsChildren: true, input: 'none',
  props: [{ key: 'title', label: 'Title', kind: 'text' }, { key: 'subtitle', label: 'Subtitle', kind: 'text' }],
  create: (o) => {
    const n = node('navBar', 'Top app bar', 'PanelTop', 'Top app bar', { x: 0, y: 0, width: 393, height: 64 },
      { ...defaultStyle(), fill: 'rgba(16,18,22,0.72)', stroke: 'rgba(255,255,255,0.06)', strokeWidth: 1, radius: 0,
        glass: { ...defaultGlass(), enabled: true, blur: 20, tint: '#101216', tintOpacity: 0.7, borderOpacity: 0.06 } }, o);
    n.text = text('Dashboard', { fontSize: 18, fontWeight: 600 });
    n.icon = { ...defaultIcon('menu'), size: 20, position: 'leading' };
    n.props = { title: 'Dashboard', subtitle: '' };
    n.layout = layout('row', { align: 'center', gap: 12, padding: { top: 0, right: 16, bottom: 0, left: 16 } });
    return n;
  },
});

register({
  type: 'sideNav', label: 'Navigation rail', category: 'Navigation', icon: 'PanelLeft',
  description: 'Vertical navigation rail with destinations.',
  supportsText: true, supportsIcon: false, supportsChildren: true, input: 'none',
  props: [{ key: 'items', label: 'Items (comma separated)', kind: 'options' }, { key: 'selected', label: 'Selected', kind: 'text' }],
  create: (o) => {
    const n = node('sideNav', 'Navigation rail', 'PanelLeft', 'Navigation rail', { x: 0, y: 0, width: 88, height: 560 },
      { ...defaultStyle(), fill: '#12151a', stroke: 'rgba(255,255,255,0.06)', strokeWidth: 1, radius: 0 }, o);
    n.props = { items: ['home', 'layers', 'palette', 'settings'], selected: 'home' };
    n.layout = layout('column', { gap: 10, padding: { top: 18, right: 10, bottom: 18, left: 10 }, align: 'center' });
    return n;
  },
});

register({
  type: 'tabs', label: 'Tabs', category: 'Navigation', icon: 'GalleryHorizontalEnd',
  description: 'Material 3 tab row with active indicator.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'items', label: 'Tabs (comma separated)', kind: 'options' }, { key: 'selected', label: 'Selected', kind: 'text' }],
  create: (o) => {
    const n = node('tabs', 'Tabs', 'GalleryHorizontalEnd', 'Tabs', { width: 320, height: 48 },
      { ...defaultStyle(), fill: 'transparent', stroke: 'rgba(255,255,255,0.08)', strokeWidth: 0 }, o);
    n.props = { items: ['Overview', 'Activity', 'Settings'], selected: 'Overview' };
    return n;
  },
});

register({
  type: 'bottomNav', label: 'Bottom navigation', category: 'Navigation', icon: 'PanelBottom',
  description: 'Bottom navigation bar with destinations.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'items', label: 'Items (comma separated)', kind: 'options' }, { key: 'selected', label: 'Selected', kind: 'text' }],
  create: (o) => {
    const n = node('bottomNav', 'Bottom navigation', 'PanelBottom', 'Bottom navigation', { x: 0, y: 780, width: 393, height: 80 },
      { ...defaultStyle(), fill: 'rgba(18,21,26,0.85)', radius: 0,
        glass: { ...defaultGlass(), enabled: true, blur: 20, tint: '#12151a', tintOpacity: 0.8, borderOpacity: 0.06 } }, o);
    n.props = { items: ['Home', 'Search', 'Library', 'Profile'], selected: 'Home' };
    return n;
  },
});

register({
  type: 'drawer', label: 'Drawer', category: 'Navigation', icon: 'PanelLeftOpen',
  description: 'Slide-over navigation drawer.',
  supportsText: true, supportsIcon: false, supportsChildren: true, input: 'none',
  props: [{ key: 'title', label: 'Title', kind: 'text' }],
  create: (o) => {
    const n = node('drawer', 'Drawer', 'PanelLeftOpen', 'Drawer', { x: 0, y: 0, width: 300, height: 852 },
      { ...defaultStyle(), fill: '#14181f', radius: [0, 24, 24, 0], stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }, o);
    n.text = text('Menu', { fontSize: 18, fontWeight: 600 });
    n.props = { title: 'Menu' };
    n.layout = layout('column', { gap: 8, padding: { top: 24, right: 16, bottom: 24, left: 16 } });
    return n;
  },
});

register({
  type: 'breadcrumbs', label: 'Breadcrumbs', category: 'Navigation', icon: 'ChevronsRight',
  description: 'Hierarchical location trail.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'items', label: 'Items (comma separated)', kind: 'options' }],
  create: (o) => {
    const n = node('breadcrumbs', 'Breadcrumbs', 'ChevronsRight', 'Breadcrumbs', { width: 320, height: 24 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.props = { items: ['Projects', 'Mobile', 'Checkout'] };
    return n;
  },
});

/* ---------------------------------------------------------------- Surfaces */

register({
  type: 'card', label: 'Card', category: 'Surfaces', icon: 'SquareStack',
  description: 'Elevated surface container with optional glass.',
  supportsText: true, supportsIcon: false, supportsChildren: true, input: 'none', props: [],
  create: (o) => {
    const n = node('card', 'Card', 'SquareStack', 'Card', { width: 320, height: 200 },
      { ...defaultStyle(), fill: '#171b22', stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1, radius: 24,
        shadows: [{ x: 0, y: 16, blur: 40, spread: -16, color: 'rgba(0,0,0,0.6)', inset: false }] }, o);
    n.text = text('Card title', { fontSize: 16, fontWeight: 600 });
    n.layout = layout('column', { gap: 10, padding: { top: 18, right: 18, bottom: 18, left: 18 } });
    return n;
  },
});

register({
  type: 'dialog', label: 'Dialog', category: 'Surfaces', icon: 'AppWindow',
  description: 'Modal surface with title, body and actions.',
  supportsText: true, supportsIcon: false, supportsChildren: true, input: 'none',
  props: [{ key: 'title', label: 'Title', kind: 'text' }, { key: 'message', label: 'Message', kind: 'textarea' }],
  create: (o) => {
    const n = node('dialog', 'Dialog', 'AppWindow', 'Dialog', { x: 40, y: 260, width: 320, height: 200 },
      { ...defaultStyle(), fill: '#1a1f27', radius: 28, stroke: 'rgba(255,255,255,0.1)', strokeWidth: 1,
        shadows: [{ x: 0, y: 30, blur: 80, spread: -20, color: 'rgba(0,0,0,0.7)', inset: false }] }, o);
    n.text = text('Delete project?', { fontSize: 18, fontWeight: 600 });
    n.props = { title: 'Delete project?', message: 'This action cannot be undone.' };
    n.layout = layout('column', { gap: 12, padding: { top: 22, right: 22, bottom: 22, left: 22 } });
    return n;
  },
});

register({
  type: 'sheet', label: 'Bottom sheet', category: 'Surfaces', icon: 'PanelBottomOpen',
  description: 'Bottom sheet surface with drag handle.',
  supportsText: true, supportsIcon: false, supportsChildren: true, input: 'none', props: [],
  create: (o) => {
    const n = node('sheet', 'Bottom sheet', 'PanelBottomOpen', 'Bottom sheet', { x: 0, y: 620, width: 393, height: 232 },
      { ...defaultStyle(), fill: '#1a1f27', radius: [28, 28, 0, 0], stroke: 'rgba(255,255,255,0.1)', strokeWidth: 1 }, o);
    n.layout = layout('column', { gap: 12, padding: { top: 28, right: 20, bottom: 20, left: 20 } });
    return n;
  },
});

register({
  type: 'popover', label: 'Popover', category: 'Surfaces', icon: 'MessageSquare',
  description: 'Floating anchored surface.',
  supportsText: true, supportsIcon: false, supportsChildren: true, input: 'none', props: [],
  create: (o) => {
    const n = node('popover', 'Popover', 'MessageSquare', 'Popover', { x: 60, y: 120, width: 240, height: 140 },
      { ...defaultStyle(), fill: '#1c2129', radius: 16, stroke: 'rgba(255,255,255,0.1)', strokeWidth: 1,
        shadows: [{ x: 0, y: 16, blur: 40, spread: -12, color: 'rgba(0,0,0,0.6)', inset: false }] }, o);
    n.layout = layout('column', { gap: 8, padding: { top: 14, right: 14, bottom: 14, left: 14 } });
    return n;
  },
});

register({
  type: 'tooltip', label: 'Tooltip', category: 'Surfaces', icon: 'Info',
  description: 'Small contextual hint.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'none', props: [],
  create: (o) => {
    const n = node('tooltip', 'Tooltip', 'Info', 'Tooltip', { x: 60, y: 120, width: 160, height: 36 },
      { ...defaultStyle(), fill: '#e6e9ef', radius: 8 }, o);
    n.text = text('Saved just now', { fontSize: 12, color: '#101216', align: 'center' });
    n.layout = layout('row', { align: 'center', justify: 'center' });
    return n;
  },
});

register({
  type: 'panel', label: 'Panel', category: 'Surfaces', icon: 'LayoutPanelTop',
  description: 'Flat surface region for grouping content.',
  supportsText: true, supportsIcon: false, supportsChildren: true, input: 'none', props: [],
  create: (o) => {
    const n = node('panel', 'Panel', 'LayoutPanelTop', 'Panel', { width: 360, height: 260 },
      { ...defaultStyle(), fill: '#12151b', radius: 20, stroke: 'rgba(255,255,255,0.07)', strokeWidth: 1 }, o);
    n.layout = layout('column', { gap: 12, padding: { top: 16, right: 16, bottom: 16, left: 16 } });
    return n;
  },
});

/* ---------------------------------------------------------------- Advanced */

register({
  type: 'chart', label: 'Chart', category: 'Advanced', icon: 'BarChart3',
  description: 'Bar or line chart with generated data.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [
    { key: 'kind', label: 'Kind', kind: 'select', options: [
      { value: 'bar', label: 'Bar' }, { value: 'line', label: 'Line' }, { value: 'area', label: 'Area' }, { value: 'donut', label: 'Donut' },
    ] },
    { key: 'series', label: 'Values (comma separated)', kind: 'options' },
    { key: 'color', label: 'Series color', kind: 'color' },
  ],
  create: (o) => {
    const n = node('chart', 'Chart', 'BarChart3', 'Chart', { width: 320, height: 200 },
      { ...defaultStyle(), fill: '#151920', radius: 18, stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }, o);
    n.text = text('Weekly activity', { fontSize: 14, fontWeight: 600 });
    n.props = { kind: 'bar', series: [42, 68, 35, 84, 57, 92, 74], color: '#4c8dff' };
    n.layout = layout('column', { gap: 8, padding: { top: 14, right: 14, bottom: 14, left: 14 } });
    return n;
  },
});

register({
  type: 'list', label: 'List', category: 'Advanced', icon: 'List',
  description: 'Vertical list with avatars and trailing metadata.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [
    { key: 'items', label: 'Items (comma separated)', kind: 'options' },
    { key: 'showAvatars', label: 'Show avatars', kind: 'boolean' },
  ],
  create: (o) => {
    const n = node('list', 'List', 'List', 'List', { width: 340, height: 260 },
      { ...defaultStyle(), fill: 'transparent' }, o);
    n.props = { items: ['Design review', 'Prototype handoff', 'Usability test', 'Release checklist'], showAvatars: true };
    n.layout = layout('column', { gap: 8 });
    return n;
  },
});

register({
  type: 'grid', label: 'Grid', category: 'Advanced', icon: 'LayoutGrid',
  description: 'Responsive tile grid.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'items', label: 'Items (comma separated)', kind: 'options' }, { key: 'columns', label: 'Columns', kind: 'number', min: 1, max: 6 }],
  create: (o) => {
    const n = node('grid', 'Grid', 'LayoutGrid', 'Grid', { width: 340, height: 240 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.props = { items: ['Analytics', 'Payments', 'Users', 'Reports', 'Settings', 'Billing'], columns: 2 };
    return n;
  },
});

register({
  type: 'carousel', label: 'Carousel', category: 'Advanced', icon: 'GalleryHorizontal',
  description: 'Horizontally scrolling cards with paging dots.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'slides', label: 'Slides (comma separated)', kind: 'options' }],
  create: (o) => {
    const n = node('carousel', 'Carousel', 'GalleryHorizontal', 'Carousel', { width: 340, height: 180 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.props = { slides: ['Onboarding', 'Tips', 'Shortcuts'] };
    return n;
  },
});

register({
  type: 'accordion', label: 'Accordion', category: 'Advanced', icon: 'ChevronsUpDown',
  description: 'Expandable sections.',
  supportsText: false, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'items', label: 'Sections (comma separated)', kind: 'options' }, { key: 'openIndex', label: 'Open index', kind: 'number', min: 0 }],
  create: (o) => {
    const n = node('accordion', 'Accordion', 'ChevronsUpDown', 'Accordion', { width: 340, height: 220 }, { ...defaultStyle(), fill: 'transparent' }, o);
    n.props = { items: ['What is Nova Studio?', 'Can I export code?', 'Does it support collaboration?'], openIndex: 0 };
    return n;
  },
});

register({
  type: 'progress', label: 'Progress', category: 'Advanced', icon: 'LoaderCircle',
  description: 'Determinate or indeterminate progress indicator.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'value', label: 'Value', kind: 'number', min: 0, max: 100 }, { key: 'indeterminate', label: 'Indeterminate', kind: 'boolean' }],
  create: (o) => {
    const n = node('progress', 'Progress', 'LoaderCircle', 'Progress', { width: 240, height: 8 },
      { ...defaultStyle(), fill: 'rgba(255,255,255,0.1)', radius: 999 }, o);
    n.props = { value: 64, indeterminate: false };
    return n;
  },
});

register({
  type: 'avatar', label: 'Avatar', category: 'Advanced', icon: 'UserRound',
  description: 'Circular user avatar with initials.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'initials', label: 'Initials', kind: 'text' }, { key: 'status', label: 'Status', kind: 'select', options: [
    { value: 'none', label: 'None' }, { value: 'online', label: 'Online' }, { value: 'busy', label: 'Busy' }, { value: 'away', label: 'Away' },
  ] }],
  create: (o) => {
    const n = node('avatar', 'Avatar', 'UserRound', 'Avatar', { width: 48, height: 48 },
      { ...defaultStyle(), fill: '#2a3444', radius: 999, stroke: 'rgba(255,255,255,0.14)', strokeWidth: 1 }, o);
    n.text = text('NS', { fontSize: 16, fontWeight: 600, align: 'center' });
    n.props = { initials: 'NS', status: 'online' };
    n.layout = layout('row', { align: 'center', justify: 'center' });
    return n;
  },
});

register({
  type: 'badge', label: 'Badge', category: 'Advanced', icon: 'Badge',
  description: 'Small status badge.',
  supportsText: true, supportsIcon: false, supportsChildren: false, input: 'none',
  props: [{ key: 'tone', label: 'Tone', kind: 'select', options: [
    { value: 'neutral', label: 'Neutral' }, { value: 'success', label: 'Success' }, { value: 'warning', label: 'Warning' }, { value: 'error', label: 'Error' },
  ] }],
  create: (o) => {
    const n = node('badge', 'Badge', 'Badge', 'Badge', { width: 84, height: 26 },
      { ...defaultStyle(), fill: 'rgba(74,222,128,0.14)', radius: 999, stroke: 'rgba(74,222,128,0.35)', strokeWidth: 1 }, o);
    n.text = text('Active', { fontSize: 11, fontWeight: 600, color: '#4ade80', align: 'center' });
    n.props = { tone: 'success' };
    n.layout = layout('row', { align: 'center', justify: 'center' });
    return n;
  },
});

register({
  type: 'chip', label: 'Chip', category: 'Advanced', icon: 'Tag',
  description: 'Compact selectable tag.',
  supportsText: true, supportsIcon: true, supportsChildren: false, input: 'none',
  props: [{ key: 'selected', label: 'Selected', kind: 'boolean' }],
  create: (o) => {
    const n = node('chip', 'Chip', 'Tag', 'Chip', { width: 110, height: 34 },
      { ...defaultStyle(), fill: 'rgba(76,141,255,0.12)', radius: 999, stroke: 'rgba(76,141,255,0.4)', strokeWidth: 1 }, o);
    n.text = text('Design', { fontSize: 13, color: '#a8c8ff' });
    n.icon = { ...defaultIcon('sparkles'), size: 14, position: 'leading', color: '#a8c8ff' };
    n.props = { selected: true };
    n.layout = layout('row', { align: 'center', justify: 'center', gap: 6 });
    return n;
  },
});

register({
  type: 'fab', label: 'FAB', category: 'Advanced', icon: 'Plus',
  description: 'Floating action button.',
  supportsText: false, supportsIcon: true, supportsChildren: false, input: 'none', props: [],
  create: (o) => {
    const n = node('fab', 'FAB', 'Plus', 'FAB', { width: 56, height: 56 },
      { ...defaultStyle(), fill: '#4c8dff', radius: 18,
        shadows: [{ x: 0, y: 10, blur: 28, spread: -8, color: 'rgba(76,141,255,0.7)', inset: false }] }, o);
    n.icon = { ...defaultIcon('plus'), size: 24, position: 'only', color: '#08121f' };
    n.layout = layout('row', { align: 'center', justify: 'center' });
    n.states = { pressed: { scale: 0.94 } };
    return n;
  },
});

export function getComponentSpec(type: string): ComponentSpec {
  return COMPONENT_REGISTRY[type] ?? COMPONENT_REGISTRY.frame;
}

export function componentCategories(): ComponentCategory[] {
  return ['Layout', 'Basic', 'Input', 'Navigation', 'Surfaces', 'Advanced'];
}

export function createComponentNode(type: NodeType, overrides?: Partial<NovaNode>): NovaNode {
  return getComponentSpec(type).create(overrides);
}
