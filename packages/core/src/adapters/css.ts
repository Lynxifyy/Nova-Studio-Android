import type { GeneratedFile, NovaDocument, NovaNode } from '../types.js';
import type { FormatAdapter, GenerateOptions } from './base.js';
import { file, slugify } from './base.js';
import { BASE_CSS, ANIMATION_CSS, renderStateCss } from '../render/html.js';
import { nodeCss, textCss, cssMapToText } from '../css.js';

function className(node: NovaNode): string {
  return `nv-${slugify(node.name)}-${node.id.replace(/[^a-z0-9]/gi, '').slice(-6)}`;
}

function collect(nodes: NovaNode[], out: NovaNode[] = []): NovaNode[] {
  for (const node of nodes) {
    out.push(node);
    collect(node.children, out);
  }
  return out;
}

export const cssAdapter: FormatAdapter = {
  id: 'css',
  label: 'CSS design system',
  description: 'Design tokens as CSS custom properties plus one class per element.',
  renderer: 'compatibility',
  supportsImport: false,
  supportsBidirectional: false,
  limitations: [
    'CSS alone cannot express hierarchy or interactions; pair it with the HTML or JavaScript export.',
    'Backdrop blur requires browser support for backdrop-filter.',
  ],
  generate(doc: NovaDocument, options: GenerateOptions = {}): GeneratedFile[] {
    const screens = doc.screens.filter((s) => !options.screenIds || options.screenIds.includes(s.id));
    const tokens: string[] = [':root {'];
    for (const [k, v] of Object.entries(doc.tokens.colors)) tokens.push(`  --nova-color-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}: ${v};`);
    for (const [k, v] of Object.entries(doc.tokens.fonts)) tokens.push(`  --nova-font-${k}: '${v}', Inter, sans-serif;`);
    for (const [k, v] of Object.entries(doc.tokens.spacing)) tokens.push(`  --nova-space-${k}: ${v}px;`);
    for (const [k, v] of Object.entries(doc.tokens.radii)) tokens.push(`  --nova-radius-${k}: ${v}px;`);
    tokens.push('}');
    const classes: string[] = [];
    for (const screen of screens) {
      for (const node of collect(screen.nodes)) {
        const cls = className(node);
        const decl = { ...nodeCss(node, doc.tokens), ...(node.text ? textCss(node, doc.tokens) : {}) };
        classes.push(`.${cls} {\n  ${cssMapToText(decl).replace(/; /g, ';\n  ')}\n}`);
      }
    }
    return [
      file('styles/tokens.css', tokens.join('\n')),
      file('styles/components.css', `${BASE_CSS}\n${ANIMATION_CSS}\n${classes.join('\n\n')}`),
      file('styles/states.css', screens.map((s) => renderStateCss(s, doc.tokens)).join('\n')),
      file('themes/dark.css', tokens.join('\n')),
      file('themes/light.css', `/* Light theme scaffold: override the same custom properties. */\n:root {\n  --nova-color-surface: #f6f7fb;\n  --nova-color-on-surface: #101216;\n  --nova-color-surface-container: #ffffff;\n}\n`),
    ];
  },
};

export const jsAdapter: FormatAdapter = {
  id: 'javascript',
  label: 'JavaScript runtime',
  description: 'The interaction runtime and a typed event bridge for embedding NOVA screens anywhere.',
  renderer: 'compatibility',
  supportsImport: false,
  supportsBidirectional: false,
  limitations: [
    'The runtime executes NOVA interactions (navigate, toggle, dialog, toast) but not arbitrary app logic.',
    'Custom interaction scripts run in the page context; review them before shipping.',
  ],
  generate(doc: NovaDocument, options: GenerateOptions = {}): GeneratedFile[] {
    const screens = doc.screens.filter((s) => !options.screenIds || options.screenIds.includes(s.id));
    return [
      file('src/nova-runtime.js', `export const NOVA_VERSION = '1.0';\nexport const screens = ${JSON.stringify(screens.map((s) => ({ id: s.id, name: s.name })), null, 2)};\n`),
      file('src/interactions.js', `// Generated interaction graph. Import into your app to wire analytics or navigation.\nexport const interactions = ${JSON.stringify(screens.map((s) => ({
        screen: s.name,
        items: collect(s.nodes).flatMap((n) => n.interactions.map((i) => ({ node: n.name, type: n.type, ...i }))),
      })), null, 2)};\n`),
      file('src/index.js', `import { interactions } from './interactions.js';\n\nexport function describeInteractionCount() {\n  return interactions.reduce((total, screen) => total + screen.items.length, 0);\n}\n`),
    ];
  },
};
