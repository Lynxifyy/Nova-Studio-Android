import type { AssetRef, DesignTokens, NovaDocument, NovaNode, Screen, TextProps } from '../types.js';
import { nodeCss, textCss, type CssMap, alphaHex } from '../css.js';
import { resolveColor, resolveToken } from '../layout.js';
import { iconSvg } from '../icons.js';

export type RenderMode = 'editor' | 'preview' | 'test' | 'export';

export interface RenderOptions {
  mode: RenderMode;
  width?: number;
  height?: number;
  showSafeArea?: boolean;
  includeAllScreens?: boolean;
  deviceLabel?: string;
  assets?: AssetRef[];
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function cssText(map: CssMap): string {
  const unsafeValue = /[;{}<>]|url\s*\(|expression\s*\(/i;
  return Object.entries(map)
    .filter(([k, v]) => /^[a-zA-Z][a-zA-Z0-9-]*$/.test(k) && !unsafeValue.test(String(v)))
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${v}`)
    .join(';');
}

function num(v: number): string {
  return `${Math.round(v * 100) / 100}px`;
}

function radiusText(radius: number | [number, number, number, number]): string {
  return Array.isArray(radius) ? radius.map((r) => `${r}px`).join(' ') : `${radius}px`;
}

function alignSelf(align: string): string {
  return align === 'center' ? 'center' : align === 'end' ? 'flex-end' : align === 'stretch' ? 'stretch' : 'flex-start';
}

function justifyCss(justify: string): string {
  switch (justify) {
    case 'center': return 'center';
    case 'end': return 'flex-end';
    case 'spaceBetween': return 'space-between';
    case 'spaceAround': return 'space-around';
    case 'spaceEvenly': return 'space-evenly';
    default: return 'flex-start';
  }
}

function gradientValue(node: NovaNode, tokens: DesignTokens): string | null {
  if (!node.style.gradient) return null;
  const stops = node.style.gradient.stops
    .map((s) => `${resolveColor(s.color, tokens)} ${Math.round(s.position * 1000) / 10}%`)
    .join(',');
  if (node.style.gradient.type === 'radial') return `radial-gradient(circle at 50% 30%,${stops})`;
  if (node.style.gradient.type === 'conic') return `conic-gradient(from ${node.style.gradient.angle}deg,${stops})`;
  return `linear-gradient(${node.style.gradient.angle}deg,${stops})`;
}

function effectFilter(node: NovaNode): string | undefined {
  if (node.style.effects.blur > 0) return `blur(${node.style.effects.blur}px)`;
  return undefined;
}

function baseDeclarations(node: NovaNode, tokens: DesignTokens, parentMode: string | null): CssMap {
  const css: CssMap = {};
  if (parentMode === null || parentMode === 'absolute') {
    css.position = 'absolute';
    css.left = num(node.frame.x);
    css.top = num(node.frame.y);
    css.width = num(node.frame.width);
    css.height = num(node.frame.height);
  } else if (parentMode === 'grid') {
    css.position = 'relative';
    css.width = '100%';
    css.height = num(node.frame.height);
  } else {
    css.position = 'relative';
    css.flex = '0 0 auto';
    css.width = num(node.frame.width);
    css.height = num(node.frame.height);
  }
  const fill = resolveColor(node.style.fill, tokens);
  const gradient = gradientValue(node, tokens);
  if (gradient) css.background = gradient;
  else css.background = fill;
  const glass = node.style.glass;
  if (glass?.enabled) {
    const tint = resolveColor(glass.tint, tokens);
    css.background = `${tint}${alphaHex(glass.tintOpacity)}`;
    css.backdropFilter = `blur(${glass.blur}px) saturate(${glass.saturation}%)`;
    css.WebkitBackdropFilter = `blur(${glass.blur}px) saturate(${glass.saturation}%)`;
    css.border = `${Math.max(1, node.style.strokeWidth)}px solid rgba(255,255,255,${glass.borderOpacity})`;
  } else if (node.style.strokeWidth > 0 && node.style.stroke !== 'transparent') {
    css.border = `${node.style.strokeWidth}px solid ${resolveColor(node.style.stroke, tokens)}`;
  }
  if (node.style.radius) css.borderRadius = radiusText(node.style.radius);
  const shadows = node.style.shadows.map((s) => `${s.inset ? 'inset ' : ''}${s.x}px ${s.y}px ${s.blur}px ${s.spread}px ${s.color}`);
  if (glass?.enabled && glass.specular > 0) {
    shadows.push(`inset 0 1px 0 rgba(255,255,255,${(0.4 * glass.specular).toFixed(3)})`);
  }
  if (shadows.length) css.boxShadow = shadows.join(',');
  if (node.style.effects.outerGlow && node.style.effects.outerGlow !== 'transparent') {
    css.boxShadow = `${css.boxShadow ? `${css.boxShadow},` : ''}0 0 ${Math.max(8, node.style.effects.glowSpread)}px ${resolveColor(node.style.effects.outerGlow, tokens)}`;
  }
  if (node.style.effects.opacity !== 1) css.opacity = node.style.effects.opacity;
  const filter = effectFilter(node);
  if (filter) css.filter = filter;
  if (node.style.effects.blendMode !== 'normal') css.mixBlendMode = node.style.effects.blendMode;
  css.overflow = node.style.effects.clipContent ? 'hidden' : 'visible';
  if (node.animation.preset !== 'none') {
    css.animation = `${node.animation.preset} ${node.animation.duration}ms ${easingCss(node.animation.easing)} ${node.animation.delay}ms ${node.animation.loop ? 'infinite' : '1'} both`;
  }
  return css;
}

function easingCss(easing: string): string {
  switch (easing) {
    case 'spring': return 'cubic-bezier(0.34,1.56,0.64,1)';
    case 'easeIn': return 'ease-in';
    case 'easeOut': return 'ease-out';
    case 'easeInOut': return 'ease-in-out';
    default: return easing;
  }
}

function flexDeclarations(node: NovaNode): CssMap {
  if (node.layout.mode === 'absolute') return {};
  const css: CssMap = {
    display: 'flex',
    flexDirection: node.layout.mode === 'row' ? 'row' : 'column',
    gap: num(node.layout.gap),
    padding: `${node.layout.padding.top}px ${node.layout.padding.right}px ${node.layout.padding.bottom}px ${node.layout.padding.left}px`,
    justifyContent: justifyCss(node.layout.justify),
    alignItems: alignSelf(node.layout.align),
    boxSizing: 'border-box',
  };
  if (node.layout.mode === 'grid') {
    css.display = 'grid';
    css.gridTemplateColumns = `repeat(${Math.max(1, node.layout.columns)},minmax(0,1fr))`;
    css.gridAutoRows = 'max-content';
    css.columnGap = num(node.layout.gap);
    css.rowGap = num(node.layout.rowGap ?? node.layout.gap);
  }
  return css;
}

function textDeclarations(text: TextProps, tokens: DesignTokens): CssMap {
  return {
    color: resolveColor(text.color, tokens),
    fontFamily: `'${text.fontFamily}',Inter,system-ui,sans-serif`,
    fontSize: num(text.fontSize),
    fontWeight: text.fontWeight,
    letterSpacing: num(text.letterSpacing),
    lineHeight: text.lineHeight,
    textAlign: text.align,
    textDecoration: text.decoration,
    textTransform: text.transform,
    margin: 0,
  };
}

function interactionAttr(node: NovaNode): string {
  if (!node.interactions.length) return '';
  return ` data-interactions="${escapeHtml(JSON.stringify(node.interactions))}"`;
}

function renderIcon(node: NovaNode, tokens: DesignTokens): string {
  if (!node.icon) return '';
  const color = node.icon.color.startsWith('$') ? resolveColor(node.icon.color, tokens) : node.icon.color;
  return `<span class="nv-icon" style="display:inline-flex;flex:0 0 auto;align-items:center">${iconSvg(node.icon.name, node.icon.size, color)}</span>`;
}

function renderTextSpan(node: NovaNode, tokens: DesignTokens, extra: CssMap = {}): string {
  if (!node.text) return '';
  const style = cssText({ ...textDeclarations(node.text, tokens), ...extra });
  return `<span class="nv-text" style="${style}">${escapeHtml(node.text.value)}</span>`;
}

function optionList(node: NovaNode, key: string): string[] {
  const raw = node.props[key];
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  if (typeof raw === 'string') return raw.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
}

/* ------------------------------------------------------- component content */

function renderControl(node: NovaNode, tokens: DesignTokens, checked: boolean): string {
  const accent = resolveColor(node.style.fill === 'transparent' ? '$primary' : node.style.fill, tokens);
  const label = node.text?.value ?? '';
  const labelStyle = node.text ? cssText({ ...textDeclarations(node.text, tokens), flex: '1 1 auto' }) : '';
  if (node.type === 'checkbox') {
    return `<span class="nv-row" style="display:flex;align-items:center;gap:10px;width:100%;height:100%">
      <span class="nv-check" style="width:20px;height:20px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;background:${checked ? accent : 'transparent'};border:1.5px solid ${checked ? accent : 'rgba(255,255,255,0.35)'}">
        ${checked ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#08121f" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="m4 12 5 5L20 6"/></svg>` : ''}
      </span><span class="nv-text" style="${labelStyle}">${escapeHtml(label)}</span></span>`;
  }
  if (node.type === 'radio') {
    return `<span class="nv-row" style="display:flex;align-items:center;gap:10px;width:100%;height:100%">
      <span class="nv-radio" style="width:20px;height:20px;border-radius:50%;border:1.5px solid ${checked ? accent : 'rgba(255,255,255,0.35)'};display:inline-flex;align-items:center;justify-content:center">
        ${checked ? `<span style="width:10px;height:10px;border-radius:50%;background:${accent}"></span>` : ''}
      </span><span class="nv-text" style="${labelStyle}">${escapeHtml(label)}</span></span>`;
  }
  const track = checked ? accent : 'rgba(255,255,255,0.18)';
  return `<span class="nv-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;height:100%">
    <span class="nv-text" style="${labelStyle}">${escapeHtml(label)}</span>
    <span class="nv-switch" style="width:44px;height:26px;border-radius:999px;background:${track};position:relative;display:inline-flex;align-items:center;padding:3px;flex:0 0 auto;transition:background 160ms ease">
      <span style="width:20px;height:20px;border-radius:50%;background:#fff;transform:translateX(${checked ? 18 : 0}px);transition:transform 160ms ease;box-shadow:0 1px 3px rgba(0,0,0,.35)"></span>
    </span></span>`;
}

function renderSlider(node: NovaNode, tokens: DesignTokens): string {
  const min = Number(node.props.min ?? 0);
  const max = Number(node.props.max ?? 100);
  const value = Number(node.props.value ?? 50);
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));
  const accent = resolveColor('$primary', tokens);
  const label = node.text?.value ?? '';
  return `<span style="display:flex;flex-direction:column;gap:8px;width:100%;height:100%;justify-content:center">
    ${label ? `<span class="nv-text" style="${cssText({ ...textDeclarations(node.text!, tokens) })}">${escapeHtml(label)}</span>` : ''}
    <span class="nv-slider" style="position:relative;display:block;height:6px;border-radius:999px;background:rgba(255,255,255,0.14);width:100%">
      <span class="nv-slider-fill" style="position:absolute;left:0;top:0;bottom:0;width:${(pct * 100).toFixed(1)}%;border-radius:999px;background:${accent}"></span>
      <span class="nv-slider-thumb" style="position:absolute;top:50%;left:${(pct * 100).toFixed(1)}%;width:18px;height:18px;border-radius:50%;background:#fff;transform:translate(-50%,-50%);box-shadow:0 2px 6px rgba(0,0,0,.4)"></span>
    </span></span>`;
}

function renderChart(node: NovaNode, tokens: DesignTokens): string {
  const series = Array.isArray(node.props.series) ? node.props.series.map(Number) : [30, 50, 20];
  const color = resolveColor(String(node.props.color ?? '$primary'), tokens);
  const kind = String(node.props.kind ?? 'bar');
  const max = Math.max(1, ...series);
  if (kind === 'donut') {
    const total = series.reduce((a, b) => a + b, 0) || 1;
    let offset = 0;
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    const segments = series.map((v, i) => {
      const len = (v / total) * circumference;
      const el = `<circle cx="50" cy="50" r="${radius}" fill="none" stroke="${i === 0 ? color : `rgba(76,141,255,${0.85 - i * 0.15})`}" stroke-width="14" stroke-dasharray="${len} ${circumference - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 50 50)"/>`;
      offset += len;
      return el;
    }).join('');
    return `<svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">${segments}</svg>`;
  }
  if (kind === 'line' || kind === 'area') {
    const points = series.map((v, i) => {
      const x = (i / Math.max(1, series.length - 1)) * 100;
      const y = 100 - (v / max) * 90 - 5;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    }).join(' ');
    const area = kind === 'area' ? `<polygon points="0,100 ${points} 100,100" fill="${color}" opacity="0.18"/>` : '';
    return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">${area}<polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const bars = series.map((v) => {
    const h = (v / max) * 100;
    return `<span style="flex:1 1 0;display:flex;align-items:flex-end;height:100%"><span style="width:100%;height:${h.toFixed(1)}%;border-radius:6px 6px 3px 3px;background:${color};opacity:.9"></span></span>`;
  }).join('');
  return `<span style="display:flex;align-items:flex-end;gap:6px;width:100%;height:100%">${bars}</span>`;
}

function renderList(node: NovaNode, tokens: DesignTokens): string {
  const items = optionList(node, 'items');
  const rows = items.map((item, i) => `
    <span style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,${i % 2 ? 0.03 : 0.05})">
      ${node.props.showAvatars === false ? '' : `<span style="width:30px;height:30px;border-radius:50%;background:${i % 2 ? 'rgba(76,141,255,0.25)' : 'rgba(139,92,246,0.25)'};display:inline-flex;align-items:center;justify-content:center;font:600 12px Inter,sans-serif;color:#e6e9ef">${escapeHtml(item.slice(0, 1).toUpperCase())}</span>`}
      <span style="flex:1 1 auto;font:500 14px Inter,sans-serif;color:${resolveColor('$onSurface', tokens)}">${escapeHtml(item)}</span>
      <span style="opacity:.5;display:inline-flex">${iconSvg('chevron-right', 16, '#a3adbd')}</span>
    </span>`).join('');
  return `<span style="display:flex;flex-direction:column;gap:8px;width:100%">${rows}</span>`;
}

function renderGrid(node: NovaNode, tokens: DesignTokens): string {
  const items = optionList(node, 'items');
  const columns = Math.max(1, Number(node.props.columns ?? node.layout.columns ?? 2));
  const tiles = items.map((item) => `
    <span style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;padding:14px;border-radius:18px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.08);min-height:92px">
      <span style="width:30px;height:30px;border-radius:10px;background:rgba(76,141,255,0.18);display:inline-flex;align-items:center;justify-content:center">${iconSvg('layers', 16, '#8ab4ff')}</span>
      <span style="font:500 13px Inter,sans-serif;color:${resolveColor('$onSurface', tokens)}">${escapeHtml(item)}</span>
    </span>`).join('');
  return `<span style="display:grid;grid-template-columns:repeat(${columns},minmax(0,1fr));gap:10px;width:100%">${tiles}</span>`;
}

function renderCarousel(node: NovaNode, tokens: DesignTokens): string {
  const slides = optionList(node, 'slides');
  const cards = slides.map((s, i) => `
    <span style="flex:0 0 78%;height:100%;border-radius:20px;background:linear-gradient(135deg,rgba(76,141,255,${0.35 - i * 0.08}),rgba(139,92,246,${0.25 - i * 0.05}));border:1px solid rgba(255,255,255,0.12);padding:16px;display:flex;flex-direction:column;justify-content:flex-end">
      <span style="font:600 15px Inter,sans-serif;color:#fff">${escapeHtml(s)}</span>
      <span style="font:400 12px Inter,sans-serif;color:rgba(255,255,255,0.65);margin-top:4px">Swipe to explore</span>
    </span>`).join('');
  const dots = slides.map((_, i) => `<span style="width:${i === 0 ? 18 : 6}px;height:6px;border-radius:999px;background:${i === 0 ? '#8ab4ff' : 'rgba(255,255,255,0.25)'}"></span>`).join('');
  return `<span style="display:flex;flex-direction:column;gap:10px;width:100%;height:100%">
    <span style="display:flex;gap:10px;flex:1 1 auto;overflow:hidden">${cards}</span>
    <span style="display:flex;gap:6px;justify-content:center">${dots}</span></span>`;
}

function renderAccordion(node: NovaNode, tokens: DesignTokens): string {
  const items = optionList(node, 'items');
  const open = Number(node.props.openIndex ?? 0);
  return `<span style="display:flex;flex-direction:column;gap:8px;width:100%">${items.map((item, i) => `
    <span style="border-radius:14px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);overflow:hidden">
      <span style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;font:500 13px Inter,sans-serif;color:${resolveColor('$onSurface', tokens)}">
        ${escapeHtml(item)}${iconSvg(i === open ? 'chevron-up' : 'chevron-down', 15, '#a3adbd')}
      </span>
      ${i === open ? `<span style="display:block;padding:0 14px 12px;font:400 12px Inter,sans-serif;color:${resolveColor('$onSurfaceVariant', tokens)};line-height:1.5">Nova Studio keeps every layer editable, so answers stay in sync with your design.</span>` : ''}
    </span>`).join('')}</span>`;
}

function renderTabs(node: NovaNode, tokens: DesignTokens): string {
  const items = optionList(node, 'items');
  const selected = String(node.props.selected ?? items[0] ?? '');
  return `<span style="display:flex;gap:6px;width:100%;height:100%;align-items:stretch;border-bottom:1px solid rgba(255,255,255,0.08)">${items.map((item) => {
    const active = item === selected;
    return `<span style="flex:1 1 0;display:flex;align-items:center;justify-content:center;position:relative;font:${active ? 600 : 500} 13px Inter,sans-serif;color:${active ? resolveColor('$onSurface', tokens) : resolveColor('$onSurfaceVariant', tokens)}">
      ${escapeHtml(item)}${active ? `<span style="position:absolute;left:18%;right:18%;bottom:0;height:3px;border-radius:3px 3px 0 0;background:${resolveColor('$primary', tokens)}"></span>` : ''}
    </span>`;
  }).join('')}</span>`;
}

const ICON_BY_LABEL: Record<string, string> = {
  home: 'home', search: 'search', library: 'layers', profile: 'user-round', settings: 'settings',
  layers: 'layers', palette: 'palette', notifications: 'bell', messages: 'message-square',
  dashboard: 'home', projects: 'folder', analytics: 'bar-chart-3',
};

function renderNavItems(node: NovaNode, tokens: DesignTokens, direction: 'row' | 'column'): string {
  const items = optionList(node, 'items');
  const selected = String(node.props.selected ?? items[0] ?? '');
  return `<span style="display:flex;flex-direction:${direction};gap:${direction === 'row' ? 8 : 6}px;width:100%;height:100%;align-items:${direction === 'row' ? 'center' : 'stretch'};justify-content:${direction === 'row' ? 'space-around' : 'flex-start'}">${items.map((item) => {
    const active = item.toLowerCase() === selected.toLowerCase();
    const iconName = ICON_BY_LABEL[item.toLowerCase()] ?? 'circle';
    return `<span style="display:flex;flex-direction:${direction === 'row' ? 'column' : 'row'};align-items:center;gap:${direction === 'row' ? 4 : 12}px;padding:${direction === 'row' ? '6px 8px' : '10px 12px'};border-radius:12px;background:${active ? 'rgba(76,141,255,0.16)' : 'transparent'};color:${active ? '#cfe0ff' : '#8d97a6'};font:${active ? 600 : 500} 11px Inter,sans-serif">
      ${iconSvg(iconName, direction === 'row' ? 20 : 18, active ? '#8ab4ff' : '#8d97a6')}
      <span>${escapeHtml(item)}</span></span>`;
  }).join('')}</span>`;
}

function renderBreadcrumbs(node: NovaNode, tokens: DesignTokens): string {
  const items = optionList(node, 'items');
  return `<span style="display:flex;align-items:center;gap:8px;font:500 12px Inter,sans-serif;color:${resolveColor('$onSurfaceVariant', tokens)};width:100%;height:100%">${items.map((item, i) => `
    <span style="color:${i === items.length - 1 ? resolveColor('$onSurface', tokens) : 'inherit'}">${escapeHtml(item)}</span>
    ${i < items.length - 1 ? iconSvg('chevron-right', 13, '#5c6675') : ''}`).join('')}</span>`;
}

function renderAvatar(node: NovaNode, tokens: DesignTokens): string {
  const status = String(node.props.status ?? 'none');
  const dotColor = status === 'online' ? '#4ade80' : status === 'busy' ? '#ff6b6b' : status === 'away' ? '#fbbf24' : 'transparent';
  const initials = node.text?.value ?? String(node.props.initials ?? 'NS');
  return `<span style="position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;font:600 ${Math.max(10, Math.round((node.frame.width || 48) / 3))}px Inter,sans-serif;color:${resolveColor(node.text?.color ?? '$onSurface', tokens)}">
    ${escapeHtml(initials)}
    ${status !== 'none' ? `<span style="position:absolute;right:1px;bottom:1px;width:30%;height:30%;min-width:8px;min-height:8px;border-radius:50%;background:${dotColor};border:2px solid ${resolveColor('$surface', tokens)}"></span>` : ''}
  </span>`;
}

function renderProgress(node: NovaNode, tokens: DesignTokens): string {
  const value = Math.max(0, Math.min(100, Number(node.props.value ?? 50)));
  const indeterminate = Boolean(node.props.indeterminate);
  const color = resolveColor('$primary', tokens);
  if (indeterminate) {
    return `<span style="position:relative;display:block;width:100%;height:100%;border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden">
      <span style="position:absolute;top:0;bottom:0;width:40%;border-radius:999px;background:${color};animation:nvIndeterminate 1.4s ease-in-out infinite"></span></span>`;
  }
  return `<span style="position:relative;display:block;width:100%;height:100%;border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden">
    <span style="position:absolute;left:0;top:0;bottom:0;width:${value}%;border-radius:999px;background:${color}"></span></span>`;
}

function renderImage(node: NovaNode, tokens: DesignTokens, assets: AssetRef[] = []): string {
  const src = String(node.props.src ?? '');
  const rawFit = String(node.props.fit ?? 'cover');
  const fit = ['cover', 'contain', 'fill', 'scale-down', 'none'].includes(rawFit) ? rawFit : 'cover';
  if (src) {
    const assetId = src.startsWith('asset:') ? src.slice(6) : '';
    const asset = assetId ? assets.find((a) => a.id === assetId) : undefined;
    const resolved = asset ? (asset.dataUrl ?? asset.path) : src;
    const safeSrc = /^(data:image\/|https?:\/\/|\.{0,2}\/|assets\/)/i.test(resolved) ? resolved : '';
    return `<img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(String(node.props.alt ?? ''))}" style="width:100%;height:100%;object-fit:${fit};display:block;border-radius:inherit"/>`;
  }
  return `<span style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:${resolveColor('$onSurfaceVariant', tokens)};background:repeating-linear-gradient(45deg,rgba(255,255,255,0.03),rgba(255,255,255,0.03) 10px,rgba(255,255,255,0.05) 10px,rgba(255,255,255,0.05) 20px)">
    ${iconSvg('image', 26, '#6b7686')}<span style="font:500 11px Inter,sans-serif">Image</span></span>`;
}

function renderInput(node: NovaNode, tokens: DesignTokens): string {
  const value = String(node.props.value ?? '');
  const placeholder = String(node.props.placeholder ?? node.text?.value ?? '');
  const icon = node.icon;
  const fallbackIcon = node.type === 'searchField' ? 'search' : node.type === 'datePicker' ? 'calendar' : node.type === 'timePicker' ? 'clock' : node.type === 'dropdown' ? 'chevron-down' : '';
  const iconName = icon?.name ?? fallbackIcon;
  const iconPosition = icon?.position ?? (node.type === 'searchField' ? 'leading' : 'trailing');
  const leading = iconName && iconPosition === 'leading' ? iconSvg(iconName, icon?.size ?? 18, '#8d97a6') : '';
  const trailing = iconName && iconPosition !== 'leading' ? iconSvg(iconName, icon?.size ?? 18, '#8d97a6') : '';
  const textStyle = node.text ? cssText(textDeclarations(node.text, tokens)) : '';
  const readOnly = node.type === 'dropdown' || node.type === 'datePicker' || node.type === 'timePicker' ? 'readonly' : '';
  return `<span style="display:flex;align-items:center;gap:10px;width:100%;height:100%">
    ${leading}
    <input class="nv-input" ${readOnly} value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" style="flex:1 1 auto;min-width:0;background:transparent;border:0;outline:0;padding:0;${textStyle}" aria-label="${escapeHtml(placeholder)}"/>
    ${trailing}</span>`;
}

function renderNodeInner(node: NovaNode, tokens: DesignTokens, assets: AssetRef[] = []): string {
  if (node.type === 'chart') return renderChart(node, tokens);
  if (node.type === 'list') return renderList(node, tokens);
  if (node.type === 'grid') return renderGrid(node, tokens);
  if (node.type === 'carousel') return renderCarousel(node, tokens);
  if (node.type === 'accordion') return renderAccordion(node, tokens);
  if (node.type === 'tabs') return renderTabs(node, tokens);
  if (node.type === 'bottomNav') return renderNavItems(node, tokens, 'row');
  if (node.type === 'sideNav') return renderNavItems(node, tokens, 'column');
  if (node.type === 'breadcrumbs') return renderBreadcrumbs(node, tokens);
  if (node.type === 'avatar') return renderAvatar(node, tokens);
  if (node.type === 'progress') return renderProgress(node, tokens);
  if (node.type === 'image') return renderImage(node, tokens, assets);
  if (node.type === 'slider') return renderSlider(node, tokens);
  if (node.type === 'checkbox' || node.type === 'radio' || node.type === 'switch') {
    return renderControl(node, tokens, node.props.checked !== false);
  }
  if (['textField', 'searchField', 'dropdown', 'datePicker', 'timePicker'].includes(node.type)) {
    return renderInput(node, tokens);
  }
  const icon = node.icon;
  const hasText = Boolean(node.text?.value);
  const onlyIcon = icon && icon.position === 'only' ? renderIcon(node, tokens) : '';
  if (onlyIcon && !hasText) return onlyIcon;
  const leading = icon?.position === 'leading' ? renderIcon(node, tokens) : '';
  const trailing = icon?.position === 'trailing' ? renderIcon(node, tokens) : '';
  return `${leading}${renderTextSpan(node, tokens, { flex: '0 1 auto' })}${trailing}`;
}

/* ------------------------------------------------------------- node markup */

export function renderNodeHtml(node: NovaNode, tokens: DesignTokens, parentMode: string | null, mode: RenderMode, assets: AssetRef[] = []): string {
  if (node.hidden) return '';
  const decl: CssMap = {
    ...baseDeclarations(node, tokens, parentMode),
    ...flexDeclarations(node),
    boxSizing: 'border-box',
  };
  if (node.type === 'group') {
    decl.background = 'transparent';
    decl.border = 'none';
    decl.boxShadow = 'none';
  }
  const isButton = node.type === 'button' || node.type === 'fab' || node.type === 'chip';
  if (isButton) decl.cursor = 'pointer';
  if (node.type === 'text') {
    decl.display = 'flex';
    decl.alignItems = 'center';
    decl.justifyContent = node.text?.align === 'center' ? 'center' : node.text?.align === 'right' ? 'flex-end' : 'flex-start';
  }
  const interactive = node.interactions.length > 0 || ['button', 'checkbox', 'radio', 'switch', 'slider', 'tabs', 'dropdown', 'accordion', 'carousel', 'bottomNav', 'sideNav', 'chip', 'fab'].includes(node.type);
  const tag = isButton ? 'button' : node.type === 'navBar' ? 'header' : 'div';
  const ariaChecked = ['checkbox', 'radio', 'switch'].includes(node.type)
    ? ` aria-checked="${node.props.checked !== false}" role="${node.type === 'switch' ? 'switch' : node.type === 'radio' ? 'radio' : 'checkbox'}"`
    : '';
  const role = node.type === 'button' ? ' role="button"' : '';
  const tabindex = interactive && mode !== 'editor' ? ' tabindex="0"' : '';
  const disabled = node.type === 'button' && node.props.loading ? ' data-loading="true"' : '';
  const style = escapeHtml(cssText(decl));
  const children = node.children.map((c) => renderNodeHtml(c, tokens, node.layout.mode, mode, assets)).join('');
  const inner = renderNodeInner(node, tokens, assets);
  const content = `<span class="nv-content" style="display:flex;align-items:${node.layout.mode === 'row' ? 'center' : 'flex-start'};justify-content:flex-start;gap:inherit;width:100%;height:100%;position:relative">${inner}</span>`;
  const loadingOverlay = node.props.loading
    ? `<span class="nv-loading" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:inherit;border-radius:inherit"><span style="width:18px;height:18px;border-radius:50%;border:2px solid rgba(255,255,255,0.25);border-top-color:#fff;animation:nvSpin 0.8s linear infinite"></span></span>`
    : '';
  return `<${tag} class="nv nv-${node.type}" data-id="${escapeHtml(node.id)}" data-type="${node.type}"${role}${tabindex}${ariaChecked}${disabled}${interactionAttr(node)} style="${style}">${content}${children}${loadingOverlay}</${tag}>`;
}

export function renderScreenMarkup(screen: Screen, tokens: DesignTokens, options: RenderOptions & { background?: string } = { mode: 'preview' }): string {
  const width = options.width ?? screen.width;
  const height = options.height ?? screen.height;
  const background = options.background ?? screen.background;
  const bg = background.startsWith('linear-gradient') || background.startsWith('radial-gradient')
    ? background
    : resolveToken(background, tokens);
  const safe = options.showSafeArea
    ? `<div class="nv-safe" aria-hidden="true" style="position:absolute;inset:0;pointer-events:none;border:1px dashed rgba(76,141,255,0.28);border-radius:2px;z-index:9999"></div>`
    : '';
  return `<div class="nv-screen" data-screen-id="${escapeHtml(screen.id)}" data-screen-name="${escapeHtml(screen.name)}" style="position:relative;width:${num(width)};height:${num(height)};background:${escapeHtml(bg)};overflow:hidden">${screen.nodes.map((n) => renderNodeHtml(n, tokens, null, options.mode, options.assets)).join('')}${safe}</div>`;
}

/* ------------------------------------------------------------ style sheets */

export function renderStateCss(screen: Screen, tokens: DesignTokens): string {
  const rules: string[] = [];
  const walk = (nodes: NovaNode[]) => {
    for (const node of nodes) {
      for (const [state, override] of Object.entries(node.states)) {
        if (!override) continue;
        const merged: NovaNode = {
          ...node,
          style: { ...node.style, ...(override.style ?? {}), effects: { ...node.style.effects, ...(override.style?.effects ?? {}) } },
          text: node.text ? { ...node.text, ...(override.text ?? {}) } : node.text,
        };
        const decl: CssMap = {};
        if (override.style) Object.assign(decl, nodeCss(merged, tokens));
        if (override.opacity !== undefined) decl.opacity = override.opacity;
        if (override.scale !== undefined) decl.transform = `scale(${override.scale})`;
        if (override.translateY !== undefined) decl.transform = `translateY(${override.translateY}px)`;
        if (!/^[A-Za-z0-9_-]+$/.test(node.id) || !/^[a-z-]+$/.test(state)) continue;
        const selector = state === 'disabled'
          ? `[data-id="${node.id}"][aria-disabled="true"]`
          : `[data-id="${node.id}"]:${state}`;
        if (Object.keys(decl).length) rules.push(`${selector}{${cssText(decl)}}`);
        if (override.text && node.text) {
          rules.push(`${selector} .nv-text{${cssText(textDeclarations(merged.text!, tokens))}}`);
        }
      }
      walk(node.children);
    }
  };
  walk(screen.nodes);
  return rules.join('\n');
}

export const ANIMATION_CSS = `
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes slideUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
@keyframes slideDown{from{opacity:0;transform:translateY(-16px)}to{opacity:1;transform:translateY(0)}}
@keyframes slideLeft{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:translateX(0)}}
@keyframes slideRight{from{opacity:0;transform:translateX(-18px)}to{opacity:1;transform:translateX(0)}}
@keyframes scaleIn{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:scale(1)}}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}
@keyframes shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes nvSpin{to{transform:rotate(360deg)}}
@keyframes nvIndeterminate{0%{left:-40%}100%{left:100%}}
`;

export const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;background:#05070a;font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
.nv{transform-origin:center center}
.nv-text{display:inline-block;white-space:pre-wrap;overflow-wrap:break-word}
.nv button,.nv input,.nv [role="button"]{font:inherit;color:inherit}
.nv:focus-visible{outline:2px solid rgba(96,165,250,.85);outline-offset:2px}
.nv-input::placeholder{color:inherit;opacity:.85}
.nv-icon svg{display:block}
.nv[data-loading="true"]{cursor:progress}
[data-mode="editor"] .nv, [data-mode="editor"] .nv *{pointer-events:none!important;user-select:none}
`;

/* ------------------------------------------------------------- standalone */

export function buildStandaloneHtml(params: {
  doc: NovaDocument;
  screenId?: string;
  width: number;
  height: number;
  mode: RenderMode;
  includeAllScreens?: boolean;
  title?: string;
  deviceLabel?: string;
}): string {
  const { doc, width, height, mode } = params;
  const tokens = doc.tokens;
  const activeId = params.screenId ?? doc.activeScreenId;
  const screens = params.includeAllScreens || mode === 'test' || mode === 'export'
    ? doc.screens
    : doc.screens.filter((s) => s.id === activeId);
  const list = screens.length ? screens : doc.screens.slice(0, 1);
  const active = list.find((s) => s.id === activeId) ?? list[0];
  const markup = list.map((screen) => {
    const isActive = screen.id === active.id;
    const inner = renderScreenMarkup(screen, tokens, { mode, width, height, assets: doc.assets });
    return `<section class="nv-stage" data-stage="${escapeHtml(screen.id)}" style="position:absolute;inset:0;display:${isActive ? 'flex' : 'none'};align-items:center;justify-content:center">${inner}</section>`;
  }).join('');
  const stateCss = list.map((s) => renderStateCss(s, tokens)).join('\n');
  const runtime = mode === 'editor' ? '' : `<script>${RUNTIME_JS}</script>`;
  const title = params.title ?? doc.name;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<title>${escapeHtml(title)}</title>
<style>${BASE_CSS}
html,body{width:100%;height:100%;overflow:hidden}
#nv-root{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#05070a}
${ANIMATION_CSS}
${stateCss}
</style></head>
<body data-mode="${mode}">
<div id="nv-root">${markup}</div>
${runtime}
</body></html>`;
}

export const RUNTIME_JS = String.raw`
(function(){
  var state={vars:{},screen:null,dialogs:[]};
  function qs(sel,root){return (root||document).querySelector(sel);}
  function show(screenId){
    document.querySelectorAll('.nv-stage').forEach(function(stage){
      stage.style.display = stage.getAttribute('data-stage')===screenId?'flex':'none';
    });
    state.screen=screenId;
    var stage=qs('[data-stage="'+screenId+'"]');
    if(stage){var sc=qs('.nv-screen',stage); if(sc){sc.style.animation='fadeIn 220ms ease both';}}
    if(window.parent){window.parent.postMessage({type:'nova:navigate',screenId:screenId},'*');}
  }
  function parse(el){
    try{return JSON.parse(el.getAttribute('data-interactions')||'[]');}catch(e){return [];}
  }
  function run(action,el){
    if(!action)return;
    switch(action.type){
      case 'navigate': show(action.screenId); break;
      case 'setState': {
        var target=qs('[data-id="'+action.targetId+'"]');
        if(target){target.dataset.props=target.dataset.props||'{}';try{var p=JSON.parse(target.dataset.props);p[action.prop]=action.value;target.dataset.props=JSON.stringify(p);}catch(e){}}
        break;
      }
      case 'toggleVisibility': {
        var t=qs('[data-id="'+action.targetId+'"]');
        if(t){t.style.display=t.style.display==='none'?'':'none';}
        break;
      }
      case 'openDialog': {
        var d=qs('[data-id="'+action.nodeId+'"]');
        if(d){d.dataset.nvDialog='open';d.style.display='';d.style.animation='scaleIn 200ms cubic-bezier(0.34,1.56,0.64,1) both';state.dialogs.push(d);}
        break;
      }
      case 'closeDialog': {
        var c=qs('[data-id="'+action.nodeId+'"]');
        if(c){c.style.display='none';c.dataset.nvDialog='closed';state.dialogs=state.dialogs.filter(function(x){return x!==c;});}
        break;
      }
      case 'setVariable': state.vars[action.name]=action.value; break;
      case 'openUrl': if(/^https?:\/\//i.test(action.url||'')) window.open(action.url,'_blank','noopener'); break;
      case 'showToast': {
        var toast=document.createElement('div');
        toast.textContent=action.message;
        toast.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1f2632;color:#e6e9ef;padding:10px 16px;border-radius:12px;font:500 13px Inter,sans-serif;z-index:99999;box-shadow:0 12px 30px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.12)';
        document.body.appendChild(toast);
        setTimeout(function(){toast.remove();},2200);
        break;
      }
      case 'custom': {
        if(document.body.getAttribute('data-mode')==='export'){ console.warn('Custom scripts are disabled in exports.'); break; }
        try{ (new Function('event','state','el',action.script))(null,state,el); }catch(e){ console.warn('Nova custom interaction failed',e); }
        break;
      }
    }
  }
  function handle(el,trigger,event){
    var list=parse(el);
    list.forEach(function(i){ if(i.trigger===trigger) run(i.action,el); });
  }
  document.addEventListener('click',function(e){
    var el=e.target.closest('[data-interactions]');
    if(!el)return;
    var type=el.getAttribute('data-type');
    if(type==='checkbox'||type==='radio'||type==='switch'){
      var checked=el.getAttribute('aria-checked')==='true';
      el.setAttribute('aria-checked',checked?'false':'true');
      var box=qs('.nv-check',el);
      if(type==='switch'){
        var thumb=el.querySelector('.nv-switch > span');
        if(thumb){thumb.style.transform='translateX('+(checked?0:18)+'px)';}
        var track=el.querySelector('.nv-switch');
        if(track){track.style.background=checked?'rgba(255,255,255,0.18)':'#4c8dff';}
      } else if(type==='checkbox'&&box){
        box.style.background=checked?'transparent':'#4c8dff';
        box.style.borderColor=checked?'rgba(255,255,255,0.35)':'#4c8dff';
        box.innerHTML=checked?'':'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#08121f" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="m4 12 5 5L20 6"/></svg>';
      } else if(type==='radio'){
        var dot=el.querySelector('.nv-radio > span');
        if(dot){dot.style.background=checked?'transparent':'#4c8dff';}
      }
    }
    handle(el,'click',e);
  },true);
  document.addEventListener('mouseover',function(e){
    var el=e.target.closest('[data-interactions]');
    if(el)handle(el,'hover',e);
  });
  document.addEventListener('focusin',function(e){
    var el=e.target.closest('[data-interactions]');
    if(el)handle(el,'focus',e);
  });
  document.addEventListener('change',function(e){
    var el=e.target.closest('[data-interactions]');
    if(el)handle(el,'change',e);
  });
  document.querySelectorAll('[data-type="dialog"]').forEach(function(d){ d.style.display='none'; });
  window.novaRuntime={show:show,state:state};
})();
`;
