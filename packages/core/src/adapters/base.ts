import type { FormatId, GeneratedFile, NovaDocument, ValidationIssue } from '../types.js';

export interface GenerateOptions {
  appName?: string;
  packageName?: string;
  screenIds?: string[];
  includeRuntime?: boolean;
}

export interface FormatAdapter {
  id: FormatId;
  label: string;
  description: string;
  renderer: 'native' | 'compatibility';
  supportsImport: boolean;
  supportsBidirectional: boolean;
  limitations: string[];
  generate(doc: NovaDocument, options?: GenerateOptions): GeneratedFile[];
  importFiles?: (files: GeneratedFile[]) => { doc: NovaDocument; warnings: ValidationIssue[]; approximate: boolean };
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'screen';
}

export function pascalCase(value: string): string {
  return slugify(value)
    .split('-')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join('') || 'Screen';
}

export function packageFor(doc: NovaDocument, override?: string): string {
  if (override) return override;
  const base = slugify(doc.name).replace(/-/g, '');
  return `com.nova.${base || 'app'}`;
}

export function text(value: string | Uint8Array | undefined): string {
  if (typeof value === 'string') return value;
  return '';
}

export function file(path: string, content: string | Uint8Array): GeneratedFile {
  return { path, content, encoding: typeof content === 'string' ? 'utf8' : 'binary' };
}

export function indent(lines: string[], level = 1): string {
  const pad = '  '.repeat(level);
  return lines.map((l) => (l ? pad + l : l)).join('\n');
}
