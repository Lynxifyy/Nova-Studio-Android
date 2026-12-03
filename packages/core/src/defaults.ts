import type {
  AnimationProps, DesignTokens, DeviceSpec, EffectsProps, GlassProps, LayoutProps, NovaNode,
  NodeType, Padding, StyleProps, TextProps, IconProps, Gradient,
} from './types.js';
import { newId } from './ids.js';

export const ZERO_PADDING: Padding = { top: 0, right: 0, bottom: 0, left: 0 };

export function pad(all: number, horizontal = all, vertical = all): Padding {
  return { top: vertical, right: horizontal, bottom: vertical, left: horizontal };
}

export const defaultEffects = (): EffectsProps => ({
  opacity: 1,
  blur: 0,
  backdropBlur: 0,
  blendMode: 'normal',
  clipContent: true,
  noise: 0,
  innerGlow: 'transparent',
  outerGlow: 'transparent',
  glowSpread: 0,
});

export const defaultGlass = (): GlassProps => ({
  enabled: false,
  blur: 24,
  tint: '#ffffff',
  tintOpacity: 0.08,
  borderOpacity: 0.24,
  specular: 0.5,
  saturation: 140,
  noise: 0,
});

export const defaultStyle = (): StyleProps => ({
  fill: '#1c1f26',
  gradient: null,
  stroke: 'transparent',
  strokeWidth: 0,
  radius: 0,
  shadows: [],
  effects: defaultEffects(),
  glass: defaultGlass(),
});

export const defaultText = (value = 'Text'): TextProps => ({
  value,
  fontFamily: 'Inter',
  fontSize: 16,
  fontWeight: 400,
  letterSpacing: 0,
  lineHeight: 1.4,
  align: 'left',
  color: '#e8eaed',
  decoration: 'none',
  transform: 'none',
});

export const defaultIcon = (name = 'star'): IconProps => ({
  name,
  size: 20,
  color: '#e8eaed',
  position: 'leading',
});

export const defaultLayout = (): LayoutProps => ({
  mode: 'absolute',
  gap: 8,
  padding: { ...ZERO_PADDING },
  justify: 'start',
  align: 'start',
  columns: 2,
  wrap: false,
});

export const defaultAnimation = (): AnimationProps => ({
  preset: 'none',
  duration: 300,
  delay: 0,
  easing: 'easeOut',
  loop: false,
  trigger: 'mount',
});

export const defaultTokens = (): DesignTokens => ({
  colors: {
    primary: '#4c8dff',
    onPrimary: '#08121f',
    primaryContainer: '#12263f',
    onPrimaryContainer: '#cfe0ff',
    secondary: '#8ab4ff',
    surface: '#101216',
    surfaceContainer: '#161a20',
    surfaceContainerHigh: '#1c2129',
    surfaceContainerHighest: '#232932',
    onSurface: '#e6e9ef',
    onSurfaceVariant: '#a3adbd',
    outline: '#3a4250',
    outlineVariant: '#242a33',
    error: '#ff6b6b',
    success: '#4ade80',
    warning: '#fbbf24',
    glassTint: '#ffffff',
    neon: '#3d8bff',
  },
  fonts: {
    display: 'Inter',
    body: 'Inter',
    mono: 'JetBrains Mono',
  },
  fontSizes: { xs: 11, sm: 13, md: 15, lg: 18, xl: 24, xxl: 32, display: 44 },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 },
  radii: { xs: 4, sm: 8, md: 12, lg: 20, full: 999 },
  shadows: {
    sm: [{ x: 0, y: 1, blur: 3, spread: 0, color: 'rgba(0,0,0,0.35)', inset: false }],
    md: [{ x: 0, y: 8, blur: 24, spread: -6, color: 'rgba(0,0,0,0.45)', inset: false }],
    lg: [{ x: 0, y: 24, blur: 60, spread: -12, color: 'rgba(0,0,0,0.55)', inset: false }],
  },
});

export const DEVICE_PRESETS: DeviceSpec[] = [
  { presetId: 'phone-compact', name: 'Phone · Compact', width: 360, height: 780, dpi: 320, pixelRatio: 2, orientation: 'portrait', safeArea: { top: 24, right: 0, bottom: 0, left: 0 }, displayScale: 1, category: 'phone' },
  { presetId: 'phone-standard', name: 'Phone · Standard', width: 393, height: 852, dpi: 420, pixelRatio: 3, orientation: 'portrait', safeArea: { top: 59, right: 0, bottom: 34, left: 0 }, displayScale: 1, category: 'phone' },
  { presetId: 'phone-large', name: 'Phone · Large', width: 430, height: 932, dpi: 460, pixelRatio: 3, orientation: 'portrait', safeArea: { top: 59, right: 0, bottom: 34, left: 0 }, displayScale: 1, category: 'phone' },
  { presetId: 'phone-pixel', name: 'Pixel 8 Pro', width: 412, height: 892, dpi: 420, pixelRatio: 2.625, orientation: 'portrait', safeArea: { top: 32, right: 0, bottom: 24, left: 0 }, displayScale: 1, category: 'phone' },
  { presetId: 'tablet-compact', name: 'Tablet · Compact', width: 600, height: 960, dpi: 240, pixelRatio: 2, orientation: 'portrait', safeArea: { top: 24, right: 0, bottom: 0, left: 0 }, displayScale: 1, category: 'tablet' },
  { presetId: 'tablet-standard', name: 'Tablet · Standard', width: 800, height: 1280, dpi: 240, pixelRatio: 2, orientation: 'portrait', safeArea: { top: 24, right: 0, bottom: 0, left: 0 }, displayScale: 1, category: 'tablet' },
  { presetId: 'tablet-large', name: 'Tablet · Large', width: 1024, height: 1366, dpi: 264, pixelRatio: 2, orientation: 'portrait', safeArea: { top: 24, right: 0, bottom: 20, left: 0 }, displayScale: 1, category: 'tablet' },
  { presetId: 'tablet-landscape', name: 'Tablet · Landscape', width: 1280, height: 800, dpi: 240, pixelRatio: 2, orientation: 'landscape', safeArea: { top: 24, right: 24, bottom: 0, left: 24 }, displayScale: 1, category: 'tablet' },
];

export const GLASS_PRESETS: { id: string; name: string; description: string; glass: GlassProps; style: Partial<StyleProps> }[] = [
  {
    id: 'frosted',
    name: 'Frosted',
    description: 'Classic iOS frosted panel: heavy blur, low tint, soft white border.',
    glass: { enabled: true, blur: 28, tint: '#ffffff', tintOpacity: 0.1, borderOpacity: 0.22, specular: 0.45, saturation: 150, noise: 0 },
    style: { radius: 24, strokeWidth: 1, stroke: 'rgba(255,255,255,0.22)', fill: 'rgba(255,255,255,0.08)' },
  },
  {
    id: 'ultra-thin',
    name: 'Ultra Thin',
    description: 'Barely-there material for layered depth.',
    glass: { enabled: true, blur: 18, tint: '#ffffff', tintOpacity: 0.04, borderOpacity: 0.14, specular: 0.3, saturation: 120, noise: 0 },
    style: { radius: 18, strokeWidth: 1, stroke: 'rgba(255,255,255,0.14)', fill: 'rgba(255,255,255,0.04)' },
  },
  {
    id: 'deep-smoke',
    name: 'Deep Smoke',
    description: 'Dark smoked glass with a cool tint and strong border.',
    glass: { enabled: true, blur: 34, tint: '#0b1220', tintOpacity: 0.55, borderOpacity: 0.18, specular: 0.6, saturation: 110, noise: 0.02 },
    style: { radius: 22, strokeWidth: 1, stroke: 'rgba(255,255,255,0.16)', fill: 'rgba(11,18,32,0.55)' },
  },
  {
    id: 'neon-rim',
    name: 'Neon Rim',
    description: 'Glass surface with a blue specular rim and ambient glow.',
    glass: { enabled: true, blur: 22, tint: '#4c8dff', tintOpacity: 0.12, borderOpacity: 0.35, specular: 0.8, saturation: 170, noise: 0 },
    style: { radius: 20, strokeWidth: 1, stroke: 'rgba(96,165,250,0.55)', fill: 'rgba(76,141,255,0.10)' },
  },
  {
    id: 'specular-card',
    name: 'Specular Card',
    description: 'Premium card with top specular highlight and layered shadows.',
    glass: { enabled: true, blur: 16, tint: '#ffffff', tintOpacity: 0.06, borderOpacity: 0.2, specular: 0.9, saturation: 130, noise: 0.01 },
    style: {
      radius: 28, strokeWidth: 1, stroke: 'rgba(255,255,255,0.18)', fill: 'rgba(255,255,255,0.05)',
      shadows: [
        { x: 0, y: 20, blur: 60, spread: -20, color: 'rgba(0,0,0,0.6)', inset: false },
        { x: 0, y: 1, blur: 0, spread: 0, color: 'rgba(255,255,255,0.12)', inset: true },
      ],
    },
  },
];

export function createNode(type: NodeType, overrides: Partial<NovaNode> = {}): NovaNode {
  const base: NovaNode = {
    id: newId(type === 'frame' || type === 'group' ? 'f' : 'n'),
    order: 'V',
    type,
    name: type,
    frame: { x: 0, y: 0, width: 200, height: 48 },
    constraints: { horizontal: 'left', vertical: 'top' },
    layout: defaultLayout(),
    style: defaultStyle(),
    props: {},
    states: {},
    interactions: [],
    animation: defaultAnimation(),
    children: [],
    hidden: false,
    locked: false,
  };
  return { ...base, ...overrides, id: overrides.id ?? base.id };
}

export function createDocumentSeed(now = new Date().toISOString()) {
  return { now };
}

export const DEFAULT_GRADIENT: Gradient = {
  type: 'linear',
  angle: 135,
  stops: [
    { color: '#4c8dff', position: 0 },
    { color: '#8b5cf6', position: 1 },
  ],
};
