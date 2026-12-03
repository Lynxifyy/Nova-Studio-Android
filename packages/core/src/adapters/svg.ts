import type { DesignTokens, GeneratedFile, NovaDocument, NovaNode, Screen } from '../types.js';
import type { FormatAdapter, GenerateOptions } from './base.js';
import { file, slugify } from './base.js';
import { escapeHtml } from '../render/html.js';
import { resolveColor } from '../layout.js';
import { iconSvg } from '../icons.js';

function gradientDefs(node: NovaNode, tokens: DesignTokens, id: string): { defs: string; fill: string } {
  if (!node.style.gradient) {
    return { defs: '', fill: escapeHtml(resolveColor(node.style.fill, tokens)) };
  }
  const stops = node.style.gradient.stops
    .map((s) => `<stop offset="${Math.round(s.position * 1000) / 10}%" stop-color="${escapeHtml(resolveColor(s.color, tokens))}"/>`)
    .join('');
  if (node.style.gradient.type === 'radial') {
    return { defs: `<radialGradient id="${id}" cx="50%" cy="30%" r="70%">${stops}</radialGradient>`, fill: `url(#${id})` };
  }
  return { defs: `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient>`, fill: `url(#${id})` };
}

function svgNode(node: NovaNode, tokens: DesignTokens, offsetX: number, offsetY: number, defs: string[], counter: { n: number }): string {
  if (node.hidden) return '';
  const x = offsetX + node.frame.x;
  const y = offsetY + node.frame.y;
  const w = node.frame.width;
  const h = node.frame.height;
  const id = `g${counter.n++}`;
  const gradient = gradientDefs(node, tokens, id);
  if (gradient.defs) defs.push(gradient.defs);
  const radius = Array.isArray(node.style.radius) ? Math.max(...node.style.radius) : node.style.radius;
  const stroke = node.style.strokeWidth > 0 ? ` stroke="${escapeHtml(resolveColor(node.style.stroke, tokens))}" stroke-width="${node.style.strokeWidth}"` : '';
  const parts: string[] = [];
  if (node.type !== 'group' && node.type !== 'text') {
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${gradient.fill}"${stroke} opacity="${node.style.effects.opacity}"/>`);
  }
  if (node.type === 'text' && node.text) {
    const t = node.text;
    const anchor = t.align === 'center' ? 'middle' : t.align === 'right' ? 'end' : 'start';
    const tx = t.align === 'center' ? x + w / 2 : t.align === 'right' ? x + w : x;
    parts.push(`<text x="${tx}" y="${y + t.fontSize}" font-family="${escapeHtml(t.fontFamily)},sans-serif" font-size="${t.fontSize}" font-weight="${t.fontWeight}" fill="${escapeHtml(resolveColor(t.color, tokens))}" text-anchor="${anchor}" letter-spacing="${t.letterSpacing}">${escapeHtml(t.value)}</text>`);
  } else if (node.text?.value && node.type !== 'text') {
    const t = node.text;
    const anchor = t.align === 'center' ? 'middle' : t.align === 'right' ? 'end' : 'start';
    const tx = t.align === 'center' ? x + w / 2 : t.align === 'right' ? x + w - 8 : x + 8;
    parts.push(`<text x="${tx}" y="${y + h / 2 + t.fontSize / 3}" font-family="${escapeHtml(t.fontFamily)},sans-serif" font-size="${t.fontSize}" font-weight="${t.fontWeight}" fill="${escapeHtml(resolveColor(t.color, tokens))}" text-anchor="${anchor}">${escapeHtml(t.value)}</text>`);
  }
  if (node.icon && node.type === 'icon') {
    const color = resolveColor(node.icon.color, tokens);
    const svg = iconSvg(node.icon.name, node.icon.size, color).replace('<svg ', `<svg x="${x + w / 2 - node.icon.size / 2}" y="${y + h / 2 - node.icon.size / 2}" `);
    parts.push(svg.replace(/<\/?svg[^>]*>/g, (m) => m));
  }
  if (node.children.length) {
    parts.push(node.children.map((child) => svgNode(child, tokens, x, y, defs, counter)).join(''));
  }
  return `<g data-id="${escapeHtml(node.id)}" data-name="${escapeHtml(node.name)}">${parts.join('')}</g>`;
}

export function screenToSvg(screen: Screen, tokens: DesignTokens): string {
  const defs: string[] = [];
  const body = screen.nodes.map((n) => svgNode(n, tokens, 0, 0, defs, { n: 0 })).join('\n');
  const bg = screen.background.startsWith('linear-gradient') ? '#0b0d11' : resolveColor(screen.background, tokens);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${screen.width}" height="${screen.height}" viewBox="0 0 ${screen.width} ${screen.height}">
  <defs>${defs.join('')}</defs>
  <rect width="100%" height="100%" fill="${escapeHtml(bg)}"/>
  ${body}
</svg>`;
}

export const svgAdapter: FormatAdapter = {
  id: 'svg',
  label: 'SVG',
  description: 'Vector snapshot of each screen. Ideal for handoff and documentation.',
  renderer: 'compatibility',
  supportsImport: false,
  supportsBidirectional: false,
  limitations: [
    'SVG is a static snapshot: interactions, inputs and animations are not represented.',
    'Backdrop blur (glassmorphism) is approximated with a translucent fill.',
    'Multi-line text is rendered as a single line.',
  ],
  generate(doc: NovaDocument, options: GenerateOptions = {}): GeneratedFile[] {
    const screens = doc.screens.filter((s) => !options.screenIds || options.screenIds.includes(s.id));
    return screens.map((screen) => file(`screens/${slugify(screen.name)}.svg`, screenToSvg(screen, doc.tokens)));
  },
};
