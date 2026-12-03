import type { GeneratedFile, NovaDocument } from '../types.js';
import type { FormatAdapter, GenerateOptions } from './base.js';
import { file, slugify } from './base.js';
import { normalizeDocument } from '../doc.js';

export const jsonAdapter: FormatAdapter = {
  id: 'json',
  label: 'JSON UI document',
  description: 'The canonical NOVA document, losslessly serialized. Supports full round-trip import.',
  renderer: 'native',
  supportsImport: true,
  supportsBidirectional: true,
  limitations: ['JSON is the canonical format, so every NOVA feature is preserved.'],
  generate(doc: NovaDocument, options: GenerateOptions = {}): GeneratedFile[] {
    const screens = doc.screens.filter((s) => !options.screenIds || options.screenIds.includes(s.id));
    const files: GeneratedFile[] = [
      file('src/ui_document.json', JSON.stringify(doc, null, 2)),
      file('src/design_tokens.json', JSON.stringify(doc.tokens, null, 2)),
      file('src/component_registry.json', JSON.stringify(doc.components, null, 2)),
      file('src/screens.json', JSON.stringify(screens.map((s) => ({ id: s.id, name: s.name, width: s.width, height: s.height })), null, 2)),
    ];
    for (const screen of screens) {
      files.push(file(`screens/${slugify(screen.name)}.json`, JSON.stringify({ screen, tokens: doc.tokens }, null, 2)));
    }
    files.push(file('src/nova-schema.json', JSON.stringify({
      schema: 'nova.document',
      version: 1,
      description: 'Canonical NOVA UI document. See documentation/project_overview.md for the field reference.',
    }, null, 2)));
    return files;
  },
  importFiles(files: GeneratedFile[]) {
    const candidate = files.find((f) => f.path.endsWith('ui_document.json'))
      ?? files.find((f) => f.path.endsWith('.json'));
    if (!candidate || typeof candidate.content !== 'string') {
      throw new Error('No JSON document found in the import set.');
    }
    const parsed = JSON.parse(candidate.content);
    const doc = normalizeDocument(parsed.doc ?? parsed);
    return { doc, warnings: [], approximate: false };
  },
};
