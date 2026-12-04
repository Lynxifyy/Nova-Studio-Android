import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import type { Db } from './db.js';
import { id, now } from './db.js';
import {
  auditDocument, buildStandaloneHtml, exportWarnings, flattenNodes, generateCode, getAdapter,
  type FormatId, type GeneratedFile, type NovaDocument, type Screen,
} from '@nova/core';
import { listAssets, getAsset } from './repositories.js';

export interface PreviewTarget {
  id: string;
  category: 'phone' | 'tablet' | 'custom' | 'landscape';
  label: string;
  width: number;
  height: number;
  scale: number;
}

export interface ExportOptions {
  format: FormatId;
  screenIds?: string[];
  includePreviews: boolean;
  includeAssets: boolean;
  includeDocumentation: boolean;
  exportName?: string;
  packageName?: string;
  previewTargets?: PreviewTarget[];
}

export interface ExportJob {
  id: string;
  projectId: string;
  userId: string;
  status: 'queued' | 'running' | 'done' | 'error';
  progress: number;
  message: string;
  error: string | null;
  filePath: string | null;
  fileName: string | null;
  sizeBytes: number;
  manifest: ExportManifest | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface ExportManifest {
  generator: string;
  version: string;
  exportedAt: string;
  project: { id: string; name: string; format: string };
  format: string;
  renderer: string;
  files: Array<{ path: string; bytes: number; sha256: string }>;
  previews: Array<{ path: string; device: string; width: number; height: number; scale: number; generated: boolean; error?: string }>;
  features: { supported: string[]; approximated: string[]; unsupported: string[] };
  warnings: string[];
  totals: { files: number; bytes: number };
}

const jobs = new Map<string, ExportJob>();

export function getJob(jobId: string): ExportJob | null {
  return jobs.get(jobId) ?? null;
}

export function listJobs(projectId: string): ExportJob[] {
  return [...jobs.values()].filter((j) => j.projectId === projectId).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
}

export function defaultPreviewTargets(doc: NovaDocument): PreviewTarget[] {
  const phone = doc.device.category === 'phone'
    ? { width: doc.device.width, height: doc.device.height }
    : { width: 393, height: 852 };
  const tablet = doc.device.category === 'tablet'
    ? { width: doc.device.width, height: doc.device.height }
    : { width: 800, height: 1280 };
  return [
    { id: 'phone-portrait', category: 'phone', label: 'Phone · Portrait', width: phone.width, height: phone.height, scale: 2 },
    { id: 'phone-landscape', category: 'landscape', label: 'Phone · Landscape', width: phone.height, height: phone.width, scale: 2 },
    { id: 'tablet-portrait', category: 'tablet', label: 'Tablet · Portrait', width: tablet.width, height: tablet.height, scale: 2 },
  ];
}

/* ------------------------------------------------------------------ previews */

type BrowserHandle = { newPage: (opts: { viewport: { width: number; height: number }; deviceScaleFactor: number }) => Promise<PageHandle>; close: () => Promise<void> };
interface PageHandle {
  setContent: (html: string, opts?: { waitUntil?: 'load' | 'domcontentloaded' }) => Promise<void>;
  screenshotElement: (selector: string) => Promise<Uint8Array>;
  close: () => Promise<void>;
}

let browserPromise: Promise<BrowserHandle | null> | null = null;

async function getBrowser(): Promise<BrowserHandle | null> {
  if (!browserPromise) {
    browserPromise = (async () => {
      try {
        const { chromium } = await import('playwright');
        console.log('[export] launching chromium');
        const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
        console.log('[export] chromium launched');
        return {
          async newPage(opts) {
            const context = await browser.newContext({ viewport: opts.viewport, deviceScaleFactor: opts.deviceScaleFactor });
            const page = await context.newPage();
            return {
              async setContent(html, options) {
                await page.setContent(html, { waitUntil: options?.waitUntil ?? 'load' });
              },
              async screenshotElement(selector) {
                const buffer = await page.locator(selector).first().screenshot({ type: 'png' });
                return new Uint8Array(buffer);
              },
              async close() {
                await context.close();
              },
            };
          },
          async close() {
            await browser.close();
          },
        };
      } catch (error) {
        console.warn('[export] Chromium is unavailable; previews will be reported as not generated.', (error as Error).message);
        return null;
      }
    })();
  }
  return browserPromise;
}

export async function renderPreviews(
  doc: NovaDocument,
  screens: Screen[],
  targets: PreviewTarget[],
): Promise<{ files: Array<{ path: string; data: Uint8Array; target: PreviewTarget; screen: Screen; generated: boolean; error?: string }>; browserAvailable: boolean }> {
  const browser = await getBrowser();
  const files: Array<{ path: string; data: Uint8Array; target: PreviewTarget; screen: Screen; generated: boolean; error?: string }> = [];
  if (!browser) {
    return { files, browserAvailable: false };
  }
  for (const target of targets) {
    for (let index = 0; index < screens.length; index++) {
      const screen = screens[index];
      const fileName = `screen_${String(index + 1).padStart(2, '0')}_${slug(screen.name)}.png`;
      const path = `preview/${target.category}/${fileName}`;
      try {
        console.log('[export] rendering', target.id, screen.name);
        const page = await browser.newPage({ viewport: { width: target.width, height: target.height }, deviceScaleFactor: target.scale });
        try {
          const html = buildStandaloneHtml({
            doc,
            screenId: screen.id,
            width: target.width,
            height: target.height,
            mode: 'export',
            title: `${doc.name} · ${screen.name}`,
          });
          await page.setContent(html, { waitUntil: 'load' });
          const data = await page.screenshotElement(`[data-stage="${screen.id}"] .nv-screen`);
          console.log('[export] rendered', path, data.length);
          files.push({ path, data, target, screen, generated: true });
        } finally {
          await page.close();
        }
      } catch (error) {
        files.push({ path, data: new Uint8Array(), target, screen, generated: false, error: (error as Error).message });
      }
    }
  }
  return { files, browserAvailable: true };
}

/* -------------------------------------------------------------------- export */

export function startExport(db: Db, input: {
  projectId: string;
  userId: string;
  userName: string;
  doc: NovaDocument;
  projectName: string;
  options: ExportOptions;
  exportDir: string;
}): ExportJob {
  const job: ExportJob = {
    id: id('exp'),
    projectId: input.projectId,
    userId: input.userId,
    status: 'queued',
    progress: 0,
    message: 'Queued',
    error: null,
    filePath: null,
    fileName: null,
    sizeBytes: 0,
    manifest: null,
    startedAt: now(),
    finishedAt: null,
  };
  jobs.set(job.id, job);
  setTimeout(() => {
    void runExport(db, job, input).catch((error) => {
      job.status = 'error';
      job.error = (error as Error).message;
      job.finishedAt = now();
    });
  }, 0);
  return job;
}

async function runExport(db: Db, job: ExportJob, input: {
  projectId: string;
  userId: string;
  userName: string;
  doc: NovaDocument;
  projectName: string;
  options: ExportOptions;
  exportDir: string;
}): Promise<void> {
  job.status = 'running';
  job.progress = 5;
  job.message = 'Validating document';
  const { doc, options } = input;
  const screens = doc.screens.filter((s) => !options.screenIds?.length || options.screenIds.includes(s.id));
  if (!screens.length) throw new Error('No screens selected for export.');

  const audit = auditDocument(doc);
  const errors = audit.filter((i) => i.level === 'error');
  if (errors.length) {
    throw new Error(`Validation failed: ${errors.map((e) => e.message).join('; ')}`);
  }
  const warnings = [
    ...audit.filter((i) => i.level === 'warning').map((i) => i.message),
    ...exportWarnings(doc, options.format).map((i) => i.message),
  ];

  const adapter = getAdapter(options.format);
  job.progress = 20;
  job.message = `Generating ${adapter.label} source`;
  const codeFiles = generateCode(doc, options.format, {
    screenIds: screens.map((s) => s.id),
    packageName: options.packageName,
    appName: options.exportName ?? doc.name,
  });

  const root = `NOVA_${slug(options.exportName ?? input.projectName)}`;
  const entries = new Map<string, Uint8Array>();

  for (const file of codeFiles) {
    entries.set(`${root}/code/${file.path}`, typeof file.content === 'string' ? strToU8(file.content) : file.content);
  }

  // Assets
  const assetManifest: Array<{ id: string; name: string; path: string; mime: string; size: number }> = [];
  if (options.includeAssets) {
    const assets = listAssets(db, input.projectId);
    for (const asset of assets) {
      const stored = getAsset(db, input.projectId, asset.id);
      if (!stored) continue;
      const folder = asset.mime.startsWith('image/') ? 'images' : asset.mime.startsWith('font/') ? 'fonts' : 'other';
      const path = `${root}/code/assets/${folder}/${safeName(asset.name)}`;
      entries.set(path, stored.data);
      assetManifest.push({ id: asset.id, name: asset.name, path: `assets/${folder}/${safeName(asset.name)}`, mime: asset.mime, size: asset.size });
    }
  }
  entries.set(`${root}/code/assets/assets_manifest.json`, strToU8(JSON.stringify({ assets: assetManifest }, null, 2)));

  // Preview images
  const previews: ExportManifest['previews'] = [];
  let previewNotice = 'Previews disabled for this export.';
  if (options.includePreviews) {
    job.progress = 40;
    job.message = 'Rendering device previews';
    const targets = options.previewTargets?.length ? options.previewTargets : defaultPreviewTargets(doc);
    const rendered = await renderPreviews(doc, screens, targets);
    if (!rendered.browserAvailable) {
      previewNotice = 'Preview rendering was unavailable: no Chromium binary is installed in this environment. No PNGs were generated (no placeholders were created).';
      for (const target of targets) {
        for (const screen of screens) {
          previews.push({ path: `preview/${target.category}/screen_${slug(screen.name)}.png`, device: target.label, width: target.width, height: target.height, scale: target.scale, generated: false, error: 'Chromium unavailable' });
        }
      }
    } else {
      for (const item of rendered.files) {
        previews.push({
          path: item.path,
          device: item.target.label,
          width: item.target.width,
          height: item.target.height,
          scale: item.target.scale,
          generated: item.generated,
          error: item.error,
        });
        if (item.generated) entries.set(`${root}/${item.path}`, item.data);
      }
      previewNotice = `Rendered ${previews.filter((p) => p.generated).length} preview image(s).`;
    }
    entries.set(`${root}/preview/preview_manifest.json`, strToU8(JSON.stringify({
      generatedAt: now(),
      notice: previewNotice,
      renderer: 'Chromium via Playwright, screenshot of the NOVA shared renderer',
      images: previews,
    }, null, 2)));
  }

  // Project documents
  job.progress = 60;
  job.message = 'Writing project metadata';
  const projectMeta = {
    id: input.projectId,
    name: input.projectName,
    format: options.format,
    exportedAt: now(),
    exportedBy: input.userName,
    screens: screens.map((s) => ({ id: s.id, name: s.name, width: s.width, height: s.height })),
    device: doc.device,
    screenCount: screens.length,
    generator: 'Nova Studio 1.0',
  };
  entries.set(`${root}/project/project.json`, strToU8(JSON.stringify(projectMeta, null, 2)));
  entries.set(`${root}/project/ui_document.json`, strToU8(JSON.stringify(doc, null, 2)));
  entries.set(`${root}/project/design_tokens.json`, strToU8(JSON.stringify(doc.tokens, null, 2)));
  entries.set(`${root}/project/component_registry.json`, strToU8(JSON.stringify({
    reusable: doc.components,
    library: flattenNodes(screens.flatMap((s) => s.nodes)).reduce<Record<string, number>>((acc, node) => {
      acc[node.type] = (acc[node.type] ?? 0) + 1;
      return acc;
    }, {}),
  }, null, 2)));
  entries.set(`${root}/project/project_metadata.json`, strToU8(JSON.stringify({
    description: doc.meta.description,
    tags: doc.meta.tags,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    activeScreenId: doc.activeScreenId,
  }, null, 2)));

  // Documentation
  if (options.includeDocumentation) {
    job.progress = 70;
    job.message = 'Writing documentation';
    entries.set(`${root}/documentation/project_overview.md`, strToU8(projectOverview(doc, screens, input.projectName)));
    entries.set(`${root}/documentation/component_reference.md`, strToU8(componentReference(screens)));
    entries.set(`${root}/documentation/export_information.md`, strToU8(exportInformation(doc, options, adapter, previewNotice, warnings)));
    entries.set(`${root}/documentation/dependencies.md`, strToU8(dependenciesFor(options.format)));
    entries.set(`${root}/code/README.md`, strToU8(codeReadme(doc, options.format, adapter.label)));
  }

  // Manifest
  job.progress = 85;
  job.message = 'Building archive';
  const fileList = [...entries.entries()].map(([path, data]) => ({
    path: path.slice(root.length + 1),
    bytes: data.length,
    sha256: createHash('sha256').update(data).digest('hex'),
  }));
  const features = {
    supported: adapter.id === 'json' ? ['all document features'] : ['layout', 'colors', 'typography', 'effects', 'interactions (where the target supports them)'],
    approximated: adapter.limitations.filter((l) => l.toLowerCase().includes('approximat') || l.toLowerCase().includes('placeholder')),
    unsupported: adapter.limitations.filter((l) => !l.toLowerCase().includes('approximat') && !l.toLowerCase().includes('placeholder')),
  };
  const manifest: ExportManifest = {
    generator: 'Nova Studio',
    version: '1.3.0',
    exportedAt: now(),
    project: { id: input.projectId, name: input.projectName, format: options.format },
    format: options.format,
    renderer: adapter.renderer,
    files: fileList,
    previews,
    features,
    warnings,
    totals: { files: fileList.length, bytes: fileList.reduce((sum, f) => sum + f.bytes, 0) },
  };
  entries.set(`${root}/NOVA_EXPORT_MANIFEST.json`, strToU8(JSON.stringify(manifest, null, 2)));

  const zipped = zipSync(Object.fromEntries([...entries.entries()].map(([path, data]) => [path, [data, { level: 6 }] as never])), { mtime: new Date() });
  mkdirSync(input.exportDir, { recursive: true });
  const fileName = `${root}.zip`;
  const filePath = join(input.exportDir, `${job.id}.zip`);
  writeFileSync(filePath, zipped);

  job.filePath = filePath;
  job.fileName = fileName;
  job.sizeBytes = zipped.length;
  job.manifest = manifest;
  job.progress = 100;
  job.status = 'done';
  job.message = `Export complete · ${fileList.length} files · ${(zipped.length / 1024).toFixed(0)} KB`;
  job.finishedAt = now();
}

/* ------------------------------------------------------------------ documents */

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'project';
}

function safeName(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function projectOverview(doc: NovaDocument, screens: Screen[], projectName: string): string {
  return `# ${projectName}

${doc.meta.description || 'Generated by Nova Studio.'}

## Screens

${screens.map((s) => `- **${s.name}** — ${s.width} × ${s.height} px · ${flattenNodes(s.nodes).length} elements`).join('\n')}

## Device

- Preset: ${doc.device.name} (${doc.device.category})
- Resolution: ${doc.device.width} × ${doc.device.height}
- Density: ${doc.device.dpi} dpi · pixel ratio ${doc.device.pixelRatio}
- Orientation: ${doc.device.orientation}

## Design tokens

### Colors
${Object.entries(doc.tokens.colors).map(([k, v]) => `- \`${k}\`: ${v}`).join('\n')}

### Typography
${Object.entries(doc.tokens.fontSizes).map(([k, v]) => `- \`${k}\`: ${v}px`).join('\n')}

### Radii
${Object.entries(doc.tokens.radii).map(([k, v]) => `- \`${k}\`: ${v}px`).join('\n')}

## Document metadata

- Created: ${doc.createdAt}
- Updated: ${doc.updatedAt}
- Tags: ${doc.meta.tags.join(', ') || '—'}
`;
}

function componentReference(screens: Screen[]): string {
  const counts: Record<string, number> = {};
  for (const screen of screens) {
    for (const node of flattenNodes(screen.nodes)) counts[node.type] = (counts[node.type] ?? 0) + 1;
  }
  return `# Component reference

| Component | Count |
| --- | --- |
${Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([type, count]) => `| ${type} | ${count} |`).join('\n')}

Each element in \`project/ui_document.json\` exposes layout, style, text, effects,
states, animation and interaction properties. Use the JSON document as the source of
truth when mapping components to your own design system.
`;
}

function exportInformation(doc: NovaDocument, options: ExportOptions, adapter: { label: string; renderer: string; limitations: string[] }, previewNotice: string, warnings: string[]): string {
  return `# Export information

- Target format: **${adapter.label}** (\`${options.format}\`)
- Renderer: ${adapter.renderer === 'native' ? 'native' : 'compatibility (approximated)'}
- Exported at: ${now()}
- Screens: ${doc.screens.length}
- Previews: ${options.includePreviews ? previewNotice : 'disabled'}
- Assets included: ${options.includeAssets ? 'yes' : 'no'}
- Documentation included: ${options.includeDocumentation ? 'yes' : 'no'}

## Known limitations

${adapter.limitations.map((l) => `- ${l}`).join('\n')}

## Validation warnings

${warnings.length ? warnings.map((w) => `- ${w}`).join('\n') : 'None.'}
`;
}

function dependenciesFor(format: FormatId): string {
  const table: Record<string, string[]> = {
    compose: ['Android SDK 35', 'Kotlin 1.9+', 'Jetpack Compose BOM 2024.09.03', 'androidx.activity:activity-compose'],
    androidNative: ['Android SDK 35', 'Kotlin 1.9+', 'Jetpack Compose BOM 2024.09.03'],
    androidXml: ['Android SDK 35', 'androidx.appcompat 1.7.0', 'Material Components 1.12.0'],
    html: ['Any modern browser', 'No build step required'],
    css: ['Any modern browser'],
    javascript: ['Any modern browser or JS runtime'],
    imgui: ['C++20 compiler', 'CMake 3.16+', 'Dear ImGui v1.90.9'],
    svg: ['Any SVG renderer'],
    json: ['None'],
    material3: ['Android SDK 35', 'Jetpack Compose Material3'],
  };
  return `# Dependencies\n\n${(table[format] ?? ['None']).map((d) => `- ${d}`).join('\n')}\n`;
}

function codeReadme(doc: NovaDocument, format: FormatId, label: string): string {
  return `# ${doc.name} — generated code

This folder contains the ${label} export produced by Nova Studio.

- \`src/\` — primary source files
- \`screens/\` — per-screen files (where the format supports them)
- \`styles/\` — theme and style sheets
- \`components/\` — reusable component definitions
- \`assets/\` — project assets
- \`configuration/\` — build configuration
- \`generated/\` — layout snapshots and derived data

Format: \`${format}\`. See \`documentation/export_information.md\` for limitations.
`;
}
