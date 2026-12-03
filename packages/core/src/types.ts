/**
 * Canonical NOVA document model.
 *
 * Every format adapter (Compose, HTML, Android XML, ImGui, SVG, JSON) is derived
 * from these types, never the other way around. The model is deliberately
 * renderer-agnostic: geometry is absolute within a parent, layout containers
 * compute child geometry at render time.
 */

export type FormatId =
  | 'json'
  | 'html'
  | 'css'
  | 'javascript'
  | 'compose'
  | 'androidXml'
  | 'androidNative'
  | 'material3'
  | 'imgui'
  | 'svg';

export type NodeType =
  // Basic
  | 'frame' | 'button' | 'text' | 'image' | 'icon' | 'divider' | 'spacer' | 'group'
  // Input
  | 'textField' | 'searchField' | 'checkbox' | 'radio' | 'switch' | 'slider'
  | 'dropdown' | 'datePicker' | 'timePicker'
  // Navigation
  | 'navBar' | 'sideNav' | 'tabs' | 'bottomNav' | 'drawer' | 'breadcrumbs'
  // Surfaces
  | 'card' | 'dialog' | 'sheet' | 'popover' | 'tooltip' | 'panel'
  // Advanced
  | 'chart' | 'list' | 'grid' | 'carousel' | 'accordion' | 'progress' | 'avatar' | 'badge' | 'chip' | 'fab';

export type Length = number | 'fill' | 'hug';

export interface Rect { x: number; y: number; width: number; height: number }

export type HorizontalConstraint = 'left' | 'right' | 'center' | 'scale' | 'leftRight';
export type VerticalConstraint = 'top' | 'bottom' | 'center' | 'scale' | 'topBottom';

export interface Constraints {
  horizontal: HorizontalConstraint;
  vertical: VerticalConstraint;
}

export type LayoutMode = 'absolute' | 'row' | 'column' | 'grid';
export type MainAxis = 'start' | 'center' | 'end' | 'spaceBetween' | 'spaceAround' | 'spaceEvenly';
export type CrossAxis = 'start' | 'center' | 'end' | 'stretch';

export interface Padding { top: number; right: number; bottom: number; left: number }

export interface LayoutProps {
  mode: LayoutMode;
  gap: number;
  rowGap?: number;
  padding: Padding;
  justify: MainAxis;
  align: CrossAxis;
  columns: number;
  wrap: boolean;
}

export interface GradientStop { color: string; position: number }

export interface Gradient {
  type: 'linear' | 'radial' | 'conic';
  angle: number;
  stops: GradientStop[];
}

export interface Shadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  inset: boolean;
}

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'color-dodge' | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity';

export interface GlassProps {
  enabled: boolean;
  blur: number;
  tint: string;
  tintOpacity: number;
  borderOpacity: number;
  specular: number;
  saturation: number;
  noise: number;
}

export interface EffectsProps {
  opacity: number;
  blur: number;
  backdropBlur: number;
  blendMode: BlendMode;
  clipContent: boolean;
  noise: number;
  innerGlow: string;
  outerGlow: string;
  glowSpread: number;
}

export interface StyleProps {
  fill: string;
  gradient: Gradient | null;
  stroke: string;
  strokeWidth: number;
  radius: number | [number, number, number, number];
  radiusTopLeft?: number;
  radiusTopRight?: number;
  radiusBottomRight?: number;
  radiusBottomLeft?: number;
  shadows: Shadow[];
  effects: EffectsProps;
  glass: GlassProps;
}

export type FontWeight = 300 | 400 | 500 | 600 | 700 | 800;

export interface TextProps {
  value: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: FontWeight;
  letterSpacing: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right' | 'justify';
  color: string;
  decoration: 'none' | 'underline' | 'line-through';
  transform: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
}

export interface IconProps {
  name: string;
  size: number;
  color: string;
  position: 'leading' | 'trailing' | 'top' | 'only';
}

export interface StateOverride {
  style?: Partial<StyleProps>;
  text?: Partial<TextProps>;
  opacity?: number;
  scale?: number;
  translateY?: number;
}

export type RuntimeState = 'default' | 'hover' | 'pressed' | 'focus' | 'disabled' | 'loading';

export interface AnimationProps {
  preset: 'none' | 'fadeIn' | 'slideUp' | 'slideDown' | 'slideLeft' | 'slideRight' | 'scaleIn' | 'pulse' | 'shimmer' | 'float';
  duration: number;
  delay: number;
  easing: 'linear' | 'ease' | 'easeIn' | 'easeOut' | 'easeInOut' | 'spring';
  loop: boolean;
  trigger: 'mount' | 'click' | 'hover' | 'scroll';
}

export type InteractionTrigger = 'click' | 'hover' | 'focus' | 'change' | 'longPress';

export type InteractionAction =
  | { type: 'navigate'; screenId: string; transition?: 'none' | 'slide' | 'fade' }
  | { type: 'setState'; targetId: string; prop: string; value: unknown }
  | { type: 'toggleVisibility'; targetId: string }
  | { type: 'openDialog'; nodeId: string }
  | { type: 'closeDialog'; nodeId: string }
  | { type: 'setVariable'; name: string; value: string | number | boolean }
  | { type: 'openUrl'; url: string }
  | { type: 'showToast'; message: string }
  | { type: 'custom'; script: string };

export interface Interaction {
  id: string;
  trigger: InteractionTrigger;
  action: InteractionAction;
}

export interface Breakpoint {
  id: string;
  name: string;
  minWidth: number;
  overrides: Record<string, NodeOverride>;
}

export interface NodeOverride {
  frame?: Partial<Rect>;
  style?: Partial<StyleProps>;
  text?: Partial<TextProps>;
  layout?: Partial<LayoutProps>;
  hidden?: boolean;
}

export interface NovaNode {
  id: string;
  /** Fractional ordering key; children are kept sorted by this value. */
  order: string;
  type: NodeType;
  name: string;
  frame: Rect;
  constraints: Constraints;
  layout: LayoutProps;
  style: StyleProps;
  text?: TextProps;
  icon?: IconProps;
  props: Record<string, unknown>;
  states: Partial<Record<RuntimeState, StateOverride>>;
  interactions: Interaction[];
  animation: AnimationProps;
  children: NovaNode[];
  hidden: boolean;
  locked: boolean;
  componentId?: string;
  componentOverrides?: Record<string, unknown>;
}

export interface DesignTokens {
  colors: Record<string, string>;
  fonts: Record<string, string>;
  fontSizes: Record<string, number>;
  spacing: Record<string, number>;
  radii: Record<string, number>;
  shadows: Record<string, Shadow[]>;
}

export interface AssetRef {
  id: string;
  name: string;
  kind: 'image' | 'icon' | 'font' | 'other';
  mime: string;
  size: number;
  /** Relative path inside the project asset store. */
  path: string;
  /** Data URL used by the renderer; may be stripped from exports when requested. */
  dataUrl?: string;
  createdAt: string;
}

export interface Screen {
  id: string;
  order: string;
  name: string;
  width: number;
  height: number;
  background: string;
  nodes: NovaNode[];
  breakpoints: Breakpoint[];
}

export interface DeviceSpec {
  presetId: string;
  name: string;
  width: number;
  height: number;
  dpi: number;
  pixelRatio: number;
  orientation: 'portrait' | 'landscape';
  safeArea: Padding;
  displayScale: number;
  category: 'phone' | 'tablet' | 'custom' | 'desktop';
}

export interface ReusableComponent {
  id: string;
  name: string;
  description: string;
  category: string;
  /** Master node tree, cloned on instantiation. */
  node: NovaNode;
  createdAt: string;
  updatedAt: string;
  preset: boolean;
}

export interface DocumentMeta {
  description: string;
  tags: string[];
  author: string;
  generator: string;
}

export interface NovaDocument {
  schema: 'nova.document';
  version: 1;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  format: FormatId;
  device: DeviceSpec;
  tokens: DesignTokens;
  screens: Screen[];
  activeScreenId: string;
  assets: AssetRef[];
  components: ReusableComponent[];
  meta: DocumentMeta;
}

export interface Clock { l: number; s: string }

export interface ValidationIssue {
  level: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  nodeId?: string;
  screenId?: string;
  path?: string;
}

export interface GeneratedFile {
  path: string;
  content: string | Uint8Array;
  encoding?: 'utf8' | 'binary';
}

export interface ImportResult {
  doc: NovaDocument;
  warnings: ValidationIssue[];
  /** True when unsupported constructs had to be represented approximately. */
  approximate: boolean;
}
