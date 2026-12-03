import { z } from 'zod';
import type { NovaDocument, ValidationIssue } from './types.js';
import { flattenNodes, normalizeDocument } from './doc.js';

export const documentSchema = z.object({
  schema: z.literal('nova.document').optional(),
  version: z.number().optional(),
  id: z.string().optional(),
  name: z.string().min(1),
  screens: z.array(z.object({
    id: z.string().optional(),
    name: z.string(),
    width: z.number().positive(),
    height: z.number().positive(),
    nodes: z.array(z.unknown()),
  })).min(1),
  tokens: z.object({
    colors: z.record(z.string(), z.string()),
  }).partial().optional(),
});

export function validateDocument(input: unknown): { doc: NovaDocument | null; issues: ValidationIssue[] } {
  const parsed = documentSchema.safeParse(input);
  const issues: ValidationIssue[] = [];
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      issues.push({
        level: 'error',
        code: 'schema.invalid',
        message: `${issue.path.join('.') || 'document'}: ${issue.message}`,
        path: issue.path.join('.'),
      });
    }
    return { doc: null, issues };
  }
  const doc = normalizeDocument(input);
  issues.push(...auditDocument(doc));
  return { doc, issues };
}

export function auditDocument(doc: NovaDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const ids = new Set<string>();
  const screenIds = new Set(doc.screens.map((s) => s.id));
  for (const screen of doc.screens) {
    if (screen.width <= 0 || screen.height <= 0) {
      issues.push({ level: 'error', code: 'screen.size', message: `Screen "${screen.name}" has an invalid size.`, screenId: screen.id });
    }
    if (!screen.nodes.length) {
      issues.push({ level: 'info', code: 'screen.empty', message: `Screen "${screen.name}" has no elements yet.`, screenId: screen.id });
    }
    for (const node of flattenNodes(screen.nodes)) {
      if (ids.has(node.id)) {
        issues.push({ level: 'error', code: 'node.duplicate-id', message: `Duplicate node id "${node.id}".`, nodeId: node.id, screenId: screen.id });
      }
      ids.add(node.id);
      if (node.frame.width <= 0 || node.frame.height <= 0) {
        issues.push({ level: 'warning', code: 'node.size', message: `"${node.name}" has a zero or negative size.`, nodeId: node.id, screenId: screen.id });
      }
      if (node.frame.x + node.frame.width < 0 || node.frame.y + node.frame.height < 0) {
        issues.push({ level: 'warning', code: 'node.offscreen', message: `"${node.name}" is positioned fully outside the screen.`, nodeId: node.id, screenId: screen.id });
      }
      for (const interaction of node.interactions) {
        if (interaction.action.type === 'navigate' && !screenIds.has(interaction.action.screenId)) {
          issues.push({ level: 'error', code: 'interaction.broken-navigate', message: `"${node.name}" navigates to a missing screen.`, nodeId: node.id, screenId: screen.id });
        }
        if ((interaction.action.type === 'openDialog' || interaction.action.type === 'closeDialog')) {
          const target = findAnywhere(doc, interaction.action.nodeId);
          if (!target) {
            issues.push({ level: 'warning', code: 'interaction.missing-target', message: `"${node.name}" references a missing target node.`, nodeId: node.id, screenId: screen.id });
          }
        }
      }
      const assetRef = typeof node.props.src === 'string' && node.props.src.startsWith('asset:')
        ? node.props.src.slice(6)
        : null;
      if (assetRef && !doc.assets.some((a) => a.id === assetRef || a.path === assetRef)) {
        issues.push({ level: 'warning', code: 'asset.missing', message: `"${node.name}" references a missing asset.`, nodeId: node.id, screenId: screen.id });
      }
    }
  }
  if (!screenIds.has(doc.activeScreenId)) {
    issues.push({ level: 'error', code: 'document.active-screen', message: 'The active screen reference is invalid.' });
  }
  return issues;
}

function findAnywhere(doc: NovaDocument, nodeId: string): boolean {
  return doc.screens.some((s) => flattenNodes(s.nodes).some((n) => n.id === nodeId));
}

export function assertValidDocument(doc: NovaDocument): void {
  const errors = auditDocument(doc).filter((i) => i.level === 'error');
  if (errors.length) {
    throw new Error(`Document validation failed: ${errors.map((e) => e.message).join('; ')}`);
  }
}
