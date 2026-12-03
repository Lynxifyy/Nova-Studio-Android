import type { DesignTokens, Gradient, NovaNode, Shadow } from './types.js';
import { resolveColor } from './layout.js';

export function gradientCss(gradient: Gradient, tokens: DesignTokens): string {
  const stops = gradient.stops
    .map((s) => `${resolveColor(s.color, tokens)} ${Math.round(s.position * 1000) / 10}%`)
    .join(', ');
  if (gradient.type === 'radial') return `radial-gradient(circle at 50% 30%, ${stops})`;
  if (gradient.type === 'conic') return `conic-gradient(from ${gradient.angle}deg, ${stops})`;
  return `linear-gradient(${gradient.angle}deg, ${stops})`;
}

export function shadowCss(shadows: Shadow[]): string {
  if (!shadows.length) return 'none';
  return shadows
    .map((s) => `${s.inset ? 'inset ' : ''}${s.x}px ${s.y}px ${s.blur}px ${s.spread}px ${s.color}`)
    .join(', ');
}

export function radiusCss(radius: number | [number, number, number, number]): string {
  if (Array.isArray(radius)) return radius.map((r) => `${r}px`).join(' ');
  return `${radius}px`;
}

export type CssMap = Record<string, string | number>;

/**
 * Convert a resolved node into CSS declarations shared by the DOM renderer and
 * the HTML/SVG code generators. Keeping one function keeps previews and exports
 * visually identical.
 */
export function nodeCss(node: NovaNode, tokens: DesignTokens): CssMap {
  const { style } = node;
  const css: CssMap = {};
  const glass = style.glass;
  const fill = resolveColor(style.fill, tokens);
  if (style.gradient) {
    css.background = gradientCss(style.gradient, tokens);
  } else if (glass?.enabled) {
    const tint = resolveColor(glass.tint, tokens);
    css.background = `linear-gradient(${tint}${alphaHex(glass.tintOpacity)}, ${tint}${alphaHex(glass.tintOpacity * 0.6)})`;
  } else {
    css.background = fill;
  }
  if (glass?.enabled) {
    const tint = resolveColor(glass.tint, tokens);
    css.backdropFilter = `blur(${glass.blur}px) saturate(${glass.saturation}%)`;
    css.WebkitBackdropFilter = `blur(${glass.blur}px) saturate(${glass.saturation}%)`;
    css.background = `${tint}${alphaHex(glass.tintOpacity)}`;
    css.borderColor = `rgba(255,255,255,${glass.borderOpacity})`;
    css.borderStyle = 'solid';
    css.borderWidth = `${Math.max(1, style.strokeWidth)}px`;
  }
  if (style.strokeWidth > 0 && style.stroke !== 'transparent' && !glass?.enabled) {
    css.border = `${style.strokeWidth}px solid ${resolveColor(style.stroke, tokens)}`;
  }
  if (style.radius) css.borderRadius = radiusCss(style.radius);
  if (style.shadows.length) css.boxShadow = shadowCss(style.shadows);
  const effects = style.effects;
  if (effects.opacity !== 1) css.opacity = effects.opacity;
  if (effects.blur > 0) css.filter = `blur(${effects.blur}px)`;
  if (effects.blendMode !== 'normal') css.mixBlendMode = effects.blendMode;
  if (!effects.clipContent) css.overflow = 'visible';
  else css.overflow = 'hidden';
  if (effects.outerGlow && effects.outerGlow !== 'transparent') {
    const glow = `0 0 ${Math.max(8, effects.glowSpread)}px ${resolveColor(effects.outerGlow, tokens)}`;
    css.boxShadow = css.boxShadow && css.boxShadow !== 'none' ? `${css.boxShadow}, ${glow}` : glow;
  }
  if (glass?.enabled && glass.specular > 0) {
    css.boxShadow = css.boxShadow && css.boxShadow !== 'none'
      ? `${css.boxShadow}, inset 0 1px 0 rgba(255,255,255,${(0.35 * glass.specular).toFixed(3)})`
      : `inset 0 1px 0 rgba(255,255,255,${(0.35 * glass.specular).toFixed(3)})`;
  }
  return css;
}

export function alphaHex(alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  return Math.round(clamped * 255).toString(16).padStart(2, '0');
}

export function cssMapToText(css: CssMap): string {
  return Object.entries(css)
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}: ${v};`)
    .join(' ');
}

export function textCss(node: NovaNode, tokens: DesignTokens): CssMap {
  if (!node.text) return {};
  const t = node.text;
  return {
    color: resolveColor(t.color, tokens),
    fontFamily: `'${t.fontFamily}', Inter, system-ui, sans-serif`,
    fontSize: `${t.fontSize}px`,
    fontWeight: t.fontWeight,
    letterSpacing: `${t.letterSpacing}px`,
    lineHeight: `${t.lineHeight}`,
    textAlign: t.align,
    textDecoration: t.decoration,
    textTransform: t.transform,
  };
}
