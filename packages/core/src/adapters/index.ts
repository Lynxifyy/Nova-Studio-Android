import type { FormatId, GeneratedFile, ImportResult, NovaDocument, ValidationIssue } from '../types.js';
import type { FormatAdapter, GenerateOptions } from './base.js';
import { jsonAdapter } from './json.js';
import { htmlAdapter } from './html.js';
import { composeAdapter } from './compose.js';
import { androidXmlAdapter } from './androidXml.js';
import { imguiAdapter } from './imgui.js';
import { svgAdapter } from './svg.js';
import { cssAdapter, jsAdapter } from './css.js';
import { material3Adapter, androidNativeAdapter } from './material3.js';

export const ADAPTERS: Record<FormatId, FormatAdapter> = {
  json: jsonAdapter,
  html: htmlAdapter,
  css: cssAdapter,
  javascript: jsAdapter,
  compose: composeAdapter,
  androidXml: androidXmlAdapter,
  androidNative: androidNativeAdapter,
  material3: material3Adapter,
  imgui: imguiAdapter,
  svg: svgAdapter,
};

export const ADAPTER_LIST: FormatAdapter[] = Object.values(ADAPTERS);

export function getAdapter(id: FormatId): FormatAdapter {
  return ADAPTERS[id] ?? jsonAdapter;
}

export function generateCode(doc: NovaDocument, format: FormatId, options: GenerateOptions = {}): GeneratedFile[] {
  return getAdapter(format).generate(doc, options);
}

export function importProject(files: GeneratedFile[]): ImportResult {
  const jsonLike = files.filter((f) => f.path.endsWith('.json') || f.path.endsWith('.html'));
  if (!jsonLike.length) {
    throw new Error('Import requires a .json or .html file.');
  }
  const jsonFile = files.find((f) => f.path.endsWith('ui_document.json')) ?? files.find((f) => f.path.endsWith('.json'));
  if (jsonFile) {
    return jsonAdapter.importFiles!(files);
  }
  return htmlAdapter.importFiles!(files);
}

/** Features present in the document that a given adapter cannot represent. */
export function exportWarnings(doc: NovaDocument, format: FormatId): ValidationIssue[] {
  const adapter = getAdapter(format);
  const issues: ValidationIssue[] = adapter.limitations.map((message, index) => ({
    level: 'warning',
    code: `export.limitation.${index}`,
    message,
  }));
  const hasGlass = doc.screens.some((s) => JSON.stringify(s).includes('"enabled":true'));
  if (hasGlass && (format === 'imgui' || format === 'androidXml' || format === 'svg')) {
    issues.push({
      level: 'warning',
      code: 'export.glass-approximated',
      message: 'Glassmorphism surfaces are approximated in this format (no backdrop blur available).',
    });
  }
  if (doc.components.length && (format === 'svg' || format === 'imgui')) {
    issues.push({
      level: 'info',
      code: 'export.components',
      message: `${doc.components.length} reusable component definition(s) are not instantiated automatically in this export.`,
    });
  }
  return issues;
}

export * from './base.js';
export { jsonAdapter, htmlAdapter, composeAdapter, androidXmlAdapter, imguiAdapter, svgAdapter, cssAdapter, jsAdapter, material3Adapter, androidNativeAdapter };
