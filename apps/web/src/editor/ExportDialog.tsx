import { useEffect, useMemo, useRef, useState } from 'react';
import { ADAPTER_LIST, auditDocument, type FormatId } from '@nova/core';
import { Button, Callout, Dialog, Field, ProgressBar, Switch, TextInput, useToast } from '../components/ui';
import { Icon } from '../lib/icons';
import { api, ApiError, downloadExport, getToken, type ExportJob, type ExportRequest } from '../lib/api';
import { useEditor } from '../store/editor';

interface PreviewTargetOption {
  id: string;
  category: 'phone' | 'tablet' | 'landscape' | 'custom';
  label: string;
  width: number;
  height: number;
  scale: number;
  enabled: boolean;
}

const DEFAULT_TARGETS: PreviewTargetOption[] = [
  { id: 'phone-portrait', category: 'phone', label: 'Phone · Portrait', width: 393, height: 852, scale: 2, enabled: true },
  { id: 'phone-landscape', category: 'landscape', label: 'Phone · Landscape', width: 852, height: 393, scale: 2, enabled: true },
  { id: 'tablet-portrait', category: 'tablet', label: 'Tablet · Portrait', width: 800, height: 1280, scale: 2, enabled: true },
];

export function ExportDialog({ projectId, projectName, open, onClose }: { projectId: string; projectName: string; open: boolean; onClose: () => void }) {
  const doc = useEditor((state) => state.doc);
  const toast = useToast();
  const [format, setFormat] = useState<FormatId>('compose');
  const [selectedScreens, setSelectedScreens] = useState<string[]>([]);
  const [includePreviews, setIncludePreviews] = useState(true);
  const [includeAssets, setIncludeAssets] = useState(true);
  const [includeDocumentation, setIncludeDocumentation] = useState(true);
  const [exportName, setExportName] = useState(projectName);
  const [packageName, setPackageName] = useState('');
  const [targets, setTargets] = useState<PreviewTargetOption[]>(DEFAULT_TARGETS);
  const [job, setJob] = useState<ExportJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!doc || !open) return;
    setSelectedScreens(doc.screens.map((screen) => screen.id));
    setExportName(projectName);
    setJob(null);
    setError(null);
  }, [doc, open, projectName]);

  useEffect(() => () => { if (pollRef.current) clearTimeout(pollRef.current); }, []);

  const issues = useMemo(() => (doc ? auditDocument(doc).filter((issue) => issue.level === 'error') : []), [doc]);
  const adapter = ADAPTER_LIST.find((entry) => entry.id === format);
  const android = format === 'compose' || format === 'androidXml' || format === 'androidNative' || format === 'material3';

  const poll = (jobId: string) => {
    pollRef.current = setTimeout(async () => {
      try {
        const { job: next } = await api.projects.exportJob(jobId);
        setJob(next);
        if (next.status === 'queued' || next.status === 'running') poll(jobId);
      } catch (pollError) {
        setError(pollError instanceof ApiError ? pollError.message : 'Lost track of the export job.');
      }
    }, 700);
  };

  const start = async () => {
    if (!doc) return;
    setStarting(true);
    setError(null);
    try {
      const request: ExportRequest = {
        format,
        screenIds: selectedScreens,
        includePreviews,
        includeAssets,
        includeDocumentation,
        exportName: exportName.trim() || projectName,
        packageName: android && packageName.trim() ? packageName.trim() : undefined,
        previewTargets: includePreviews
          ? targets.filter((target) => target.enabled).map(({ enabled: _enabled, ...target }) => target)
          : undefined,
      };
      const { job: created } = await api.projects.exportProject(projectId, request);
      setJob(created);
      poll(created.id);
    } catch (startError) {
      setError(startError instanceof ApiError ? startError.message : 'Could not start export');
    } finally {
      setStarting(false);
    }
  };

  const reset = () => {
    setJob(null);
    setError(null);
  };

  const running = job?.status === 'queued' || job?.status === 'running';
  const done = job?.status === 'done';

  return (
    <Dialog open={open} onClose={onClose} title="Export project" description="Generate a real ZIP archive with source code, project files, documentation and rendered previews." width="wide">
      {!job || job.status === 'error' ? (
        <>
          <div className="field">
            <label>Output format</label>
            <div className="col" style={{ gap: 6, maxHeight: 240, overflow: 'auto' }}>
              {ADAPTER_LIST.map((entry) => (
                <button key={entry.id} type="button" className="export-option" data-selected={format === entry.id} onClick={() => setFormat(entry.id)} style={{ textAlign: 'left' }}>
                  <span className="opt-icon"><Icon name={entry.id === 'compose' ? 'smartphone' : entry.id === 'html' ? 'code' : entry.id === 'imgui' ? 'monitor' : entry.id === 'svg' ? 'image' : entry.id === 'json' ? 'file' : 'layers'} size={15} /></span>
                  <span className="opt-info">
                    <span className="name">{entry.label} <span className={`chip ${entry.renderer === 'native' ? 'success' : ''}`}>{entry.renderer === 'native' ? 'native' : 'compatibility'}</span></span>
                    <span className="desc">{entry.description}</span>
                  </span>
                  {format === entry.id ? <Icon name="check" size={15} style={{ color: 'var(--primary)', marginTop: 6 }} /> : null}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label>Screens · {selectedScreens.length}/{doc?.screens.length ?? 0}</label>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {(doc?.screens ?? []).map((screen) => (
                <button key={screen.id} type="button" className="pill" data-active={selectedScreens.includes(screen.id)} onClick={() => {
                  setSelectedScreens((current) => current.includes(screen.id) ? current.filter((id) => id !== screen.id) : [...current, screen.id]);
                }}>
                  <Icon name={selectedScreens.includes(screen.id) ? 'check-square' : 'square'} size={11} /> {screen.name}
                </button>
              ))}
              <button type="button" className="pill" onClick={() => setSelectedScreens(doc?.screens.map((screen) => screen.id) ?? [])}>All</button>
            </div>
          </div>

          <div className="field-grid">
            <Field label="Export name">
              <TextInput value={exportName} onChange={(event) => setExportName(event.target.value)} maxLength={80} />
            </Field>
            {android ? (
              <Field label="Package name" hint="e.g. com.example.app">
                <TextInput value={packageName} onChange={(event) => setPackageName(event.target.value)} placeholder="com.nova.app" />
              </Field>
            ) : null}
          </div>

          <div className="col" style={{ gap: 6 }}>
            <Switch checked={includePreviews} onChange={setIncludePreviews} label="Render PNG previews (phone, tablet, landscape)" />
            {includePreviews ? (
              <div className="col" style={{ gap: 6, paddingLeft: 4 }}>
                {targets.map((target, index) => (
                  <div key={target.id} className="row" style={{ gap: 8 }}>
                    <Switch checked={target.enabled} onChange={(value) => setTargets((current) => current.map((entry, i) => (i === index ? { ...entry, enabled: value } : entry)))} />
                    <span className="small grow">{target.label}</span>
                    <input className="input input-sm input-mono" style={{ width: 66 }} type="number" value={target.width} onChange={(event) => setTargets((current) => current.map((entry, i) => (i === index ? { ...entry, width: Number(event.target.value) || 1 } : entry)))} />
                    <span className="tiny subtle">×</span>
                    <input className="input input-sm input-mono" style={{ width: 66 }} type="number" value={target.height} onChange={(event) => setTargets((current) => current.map((entry, i) => (i === index ? { ...entry, height: Number(event.target.value) || 1 } : entry)))} />
                    <input className="input input-sm input-mono" style={{ width: 52 }} type="number" step={0.5} value={target.scale} onChange={(event) => setTargets((current) => current.map((entry, i) => (i === index ? { ...entry, scale: Number(event.target.value) || 1 } : entry)))} />
                  </div>
                ))}
                <Button size="sm" variant="ghost" icon="plus" onClick={() => setTargets((current) => [...current, { id: `custom-${current.length}`, category: 'custom', label: `Custom ${current.length}`, width: 500, height: 900, scale: 2, enabled: true }])}>Add custom size</Button>
              </div>
            ) : null}
            <Switch checked={includeAssets} onChange={setIncludeAssets} label="Include project assets" />
            <Switch checked={includeDocumentation} onChange={setIncludeDocumentation} label="Include documentation" />
          </div>

          {issues.length ? <Callout tone="danger" icon="x">Export blocked: {issues.map((issue) => issue.message).join(' · ')}</Callout> : null}
          {error ? <Callout tone="danger" icon="x">{error}</Callout> : null}
          <Callout tone="info" icon="info">
            Target: <span className="strong">{adapter?.label}</span>. {adapter?.limitations[0]}
            {' '}Preview PNGs are rendered with Chromium from the same renderer used by the editor.
          </Callout>
        </>
      ) : null}

      {running ? (
        <div className="col" style={{ gap: 10, padding: '8px 0' }}>
          <div className="row"><span className="small strong grow">{job?.message}</span><span className="mono tiny">{job?.progress}%</span></div>
          <ProgressBar value={job?.progress ?? 0} />
          <span className="tiny subtle">Rendering screenshots and assembling the ZIP archive…</span>
        </div>
      ) : null}

      {done && job ? (
        <div className="col" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 10 }}>
            <span className="icon-btn lg" style={{ background: 'rgba(74,222,128,0.14)', color: 'var(--success)' }}><Icon name="check" size={18} /></span>
            <div className="col" style={{ gap: 2 }}>
              <span className="title-sm">Export complete</span>
              <span className="small subtle">{job.manifest?.totals.files ?? 0} files · {((job.sizeBytes ?? 0) / 1024).toFixed(0)} KB · {job.fileName}</span>
            </div>
            <span className="spacer" />
            <Button variant="primary" icon="download" onClick={() => void downloadExport(job.id, job.fileName ?? 'nova-export.zip', getToken()).catch(() => toast.push('Download failed', 'error'))}>Download ZIP</Button>
          </div>

          <div className="field-grid">
            <div className="col" style={{ gap: 4 }}>
              <span className="label">Previews</span>
              {(job.manifest?.previews ?? []).slice(0, 6).map((preview) => (
                <span key={preview.path} className="tiny subtle">
                  <Icon name={preview.generated ? 'check' : 'x'} size={10} /> {preview.device} · {preview.width}×{preview.height}
                  {preview.error ? ` — ${preview.error}` : ''}
                </span>
              ))}
            </div>
            <div className="col" style={{ gap: 4 }}>
              <span className="label">Archive contents</span>
              {(job.manifest?.files ?? []).slice(0, 6).map((entry) => (
                <span key={entry.path} className="export-file"><Icon name="file" size={10} /> {entry.path}</span>
              ))}
              {(job.manifest?.files.length ?? 0) > 6 ? <span className="tiny subtle">+ {(job.manifest?.files.length ?? 0) - 6} more files</span> : null}
            </div>
          </div>

          {(job.manifest?.warnings.length ?? 0) > 0 ? (
            <div className="warn-list">
              {job.manifest!.warnings.slice(0, 4).map((warning, index) => (
                <div key={index} className="warn-item"><Icon name="triangle" size={13} style={{ flex: '0 0 auto', marginTop: 1 }} /><span>{warning}</span></div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {job?.status === 'error' ? <Callout tone="danger" icon="x">Export failed: {job.error}</Callout> : null}

      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        {done || job?.status === 'error' ? <Button variant="outlined" icon="rotate-ccw" onClick={reset}>Export again</Button> : null}
        <Button variant="ghost" onClick={onClose}>Close</Button>
        {!done && job?.status !== 'error' ? (
          <Button variant="primary" icon="download" onClick={() => void start()} disabled={starting || running || selectedScreens.length === 0 || issues.length > 0}>
            {starting || running ? <span className="spinner" /> : null} {running ? 'Exporting…' : 'Start export'}
          </Button>
        ) : null}
      </div>
    </Dialog>
  );
}
