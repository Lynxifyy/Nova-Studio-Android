import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Callout, Dialog, IconButton, TextInput, Tooltip, useToast } from '../components/ui';
import { Icon } from '../lib/icons';
import { Canvas } from '../editor/Canvas';
import { CodePanel } from '../editor/CodePanel';
import { CommentsPanel } from '../editor/CommentsPanel';
import { CommandPalette } from '../editor/CommandPalette';
import { ComponentLibrary } from '../editor/ComponentLibrary';
import { EditorToolbar } from '../editor/EditorToolbar';
import { ExportDialog } from '../editor/ExportDialog';
import { Inspector } from '../editor/Inspector';
import { LayersPanel } from '../editor/LayersPanel';
import { PreviewStage } from '../editor/PreviewStage';
import { ScreensPanel } from '../editor/ScreensPanel';
import { AssetsPanel } from '../editor/AssetsPanel';
import { TemplatesPanel } from '../editor/TemplatesPanel';
import { TestStage } from '../editor/TestStage';
import { TokensPanel } from '../editor/TokensPanel';
import { ShareDialog } from '../components/ShareDialog';
import { useEditor } from '../store/editor';
import { useUi } from '../store/ui';

type LeftTab = 'layers' | 'components' | 'screens' | 'assets' | 'templates';
type RightTab = 'inspect' | 'theme' | 'comments';

const LEFT_TABS: { value: LeftTab; icon: string; label: string }[] = [
  { value: 'layers', icon: 'layers', label: 'Layers' },
  { value: 'components', icon: 'layout-grid', label: 'Components' },
  { value: 'screens', icon: 'smartphone', label: 'Screens' },
  { value: 'assets', icon: 'image', label: 'Assets' },
  { value: 'templates', icon: 'sparkles', label: 'Templates' },
];

export default function EditorPage() {
  const { projectId = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const load = useEditor((state) => state.load);
  const unload = useEditor((state) => state.unload);
  const loading = useEditor((state) => state.loading);
  const error = useEditor((state) => state.error);
  const doc = useEditor((state) => state.doc);
  const project = useEditor((state) => state.project);
  const mode = useEditor((state) => state.mode);
  const recovery = useEditor((state) => state.recovery);
  const restoreRecovery = useEditor((state) => state.restoreRecovery);
  const discardRecovery = useEditor((state) => state.discardRecovery);
  const versions = useEditor((state) => state.versions);
  const saveVersion = useEditor((state) => state.saveVersion);
  const restoreVersion = useEditor((state) => state.restoreVersion);
  const comments = useEditor((state) => state.comments);
  const setShortcutsOpen = useUi((state) => state.setShortcutsOpen);

  const [leftTab, setLeftTab] = useState<LeftTab>('layers');
  const [rightTab, setRightTab] = useState<RightTab>('inspect');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versionLabel, setVersionLabel] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (projectId) void load(projectId);
    return () => unload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    const onNotification = (event: Event) => {
      const detail = (event as CustomEvent<{ title?: string }>).detail;
      toast.push(detail?.title ?? 'New project notification', 'info');
    };
    window.addEventListener('nova:notification', onNotification);
    return () => window.removeEventListener('nova:notification', onNotification);
  }, [toast]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable));
      const store = useEditor.getState();
      const mod = event.metaKey || event.ctrlKey;
      if (event.key === 'Escape') {
        store.select([]);
        return;
      }
      if (typing) return;
      if (mod && event.key.toLowerCase() === 'k') { event.preventDefault(); useUi.getState().setPaletteOpen(true); return; }
      if (mod && event.key === 's') { event.preventDefault(); void store.saveNow(); toast.push('Saved'); return; }
      if (mod && event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey) store.redo(); else store.undo(); return; }
      if (mod && event.key.toLowerCase() === 'y') { event.preventDefault(); store.redo(); return; }
      if (mod && event.key.toLowerCase() === 'd') { event.preventDefault(); store.duplicateSelection(); return; }
      if (mod && event.key.toLowerCase() === 'c') { event.preventDefault(); store.copySelection(); return; }
      if (mod && event.key.toLowerCase() === 'v') { event.preventDefault(); store.paste(); return; }
      if (mod && event.key.toLowerCase() === 'a') { event.preventDefault(); store.selectAll(); return; }
      if (mod && event.key.toLowerCase() === 'g') { event.preventDefault(); if (event.shiftKey) store.ungroupSelection(); else store.groupSelection(); return; }
      if (mod && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault();
        store.setMode((['design', 'preview', 'test', 'code'] as const)[Number(event.key) - 1]);
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); store.deleteSelection(); return; }
      if (event.key.startsWith('Arrow')) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        store.moveSelectionBy(dx, dy);
        return;
      }
      if (event.shiftKey && event.key === '?') { setShortcutsOpen(true); }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !doc) {
    return (
      <div className="center" style={{ height: '100%', flexDirection: 'column', gap: 12 }}>
        <span className="brand-mark">N</span>
        <span className="spinner" />
        <span className="small subtle">Opening project…</span>
      </div>
    );
  }

  if (error || !doc || !project) {
    return (
      <div className="center" style={{ height: '100%', flexDirection: 'column', gap: 12, padding: 24 }}>
        <span className="icon-btn lg" style={{ background: 'rgba(255,107,107,0.14)', color: 'var(--danger)' }}><Icon name="x" size={20} /></span>
        <span className="title">Unable to open project</span>
        <span className="small subtle">{error ?? 'The project could not be found.'}</span>
        <div className="row" style={{ gap: 8 }}>
          <Button variant="outlined" onClick={() => navigate('/')}>Back to projects</Button>
          <Button variant="primary" icon="rotate-ccw" onClick={() => void load(projectId)}>Retry</Button>
        </div>
      </div>
    );
  }

  const full = mode !== 'design';
  const bodyClass = full ? 'editor-body full' : `editor-body ${leftOpen ? '' : 'no-left'} ${rightOpen ? '' : 'no-inspector'}`.trim();
  const openComments = comments.filter((comment) => !comment.resolved).length;

  return (
    <div className="editor">
      <EditorToolbar
        onExport={() => setExportOpen(true)}
        onShare={() => setShareOpen(true)}
        onVersions={() => setVersionsOpen(true)}
        onToggleLeft={() => setLeftOpen(!leftOpen)}
        onToggleRight={() => setRightOpen(!rightOpen)}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onComments={() => { setRightOpen(true); setRightTab('comments'); }}
      />

      {recovery ? (
        <div style={{ padding: '8px 12px', borderBottom: '1px solid rgba(251,191,36,0.3)', background: 'rgba(251,191,36,0.08)' }}>
          <div className="row" style={{ gap: 8 }}>
            <Icon name="history" size={15} style={{ color: 'var(--warning)' }} />
            <span className="small grow">Recovered an unsaved draft from {new Date(recovery.at).toLocaleString()}. Restore it or discard it.</span>
            <Button size="sm" variant="tonal" onClick={() => { restoreRecovery(); toast.push('Draft restored', 'success'); }}>Restore draft</Button>
            <Button size="sm" variant="ghost" onClick={discardRecovery}>Discard</Button>
          </div>
        </div>
      ) : null}

      <div className={bodyClass}>
        {!full && leftOpen ? (
          <aside className="panel">
            <div className="panel-tabs">
              {LEFT_TABS.map((tab) => (
                <Tooltip key={tab.value} label={tab.label} side="bottom">
                  <button type="button" data-active={leftTab === tab.value} onClick={() => setLeftTab(tab.value)} aria-label={tab.label}>
                    <Icon name={tab.icon} size={15} />
                  </button>
                </Tooltip>
              ))}
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              {leftTab === 'layers' ? <LayersPanel /> : null}
              {leftTab === 'components' ? <ComponentLibrary /> : null}
              {leftTab === 'screens' ? <ScreensPanel /> : null}
              {leftTab === 'assets' ? <AssetsPanel /> : null}
              {leftTab === 'templates' ? <TemplatesPanel /> : null}
            </div>
          </aside>
        ) : null}

        <div style={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
          {mode === 'design' ? <Canvas /> : null}
          {mode === 'preview' ? <PreviewStage /> : null}
          {mode === 'test' ? <TestStage /> : null}
          {mode === 'code' ? <CodePanel /> : null}
        </div>

        {!full && rightOpen ? (
          <aside className="panel right">
            <div className="panel-tabs">
              <button type="button" data-active={rightTab === 'inspect'} onClick={() => setRightTab('inspect')}><Icon name="sliders-horizontal" size={12} /> Design</button>
              <button type="button" data-active={rightTab === 'theme'} onClick={() => setRightTab('theme')}><Icon name="palette" size={12} /> Theme</button>
              <button type="button" data-active={rightTab === 'comments'} onClick={() => setRightTab('comments')}>
                <Icon name="comment" size={12} /> Comments{openComments ? ` (${openComments})` : ''}
              </button>
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              {rightTab === 'inspect' ? <Inspector /> : null}
              {rightTab === 'theme' ? <TokensPanel /> : null}
              {rightTab === 'comments' ? <CommentsPanel /> : null}
            </div>
          </aside>
        ) : null}
      </div>

      <ExportDialog projectId={project.id} projectName={project.name} open={exportOpen} onClose={() => setExportOpen(false)} />
      <ShareDialog projectId={project.id} projectName={project.name} open={shareOpen} onClose={() => setShareOpen(false)} />
      <CommandPalette onExport={() => setExportOpen(true)} onShare={() => setShareOpen(true)} />

      <Dialog open={versionsOpen} onClose={() => setVersionsOpen(false)} title="Version history" description="Snapshots are stored on the server. Restoring replaces the live document for everyone." width="wide">
        <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
          <div className="grow">
            <label className="field"><span className="small strong">Snapshot label</span><TextInput value={versionLabel} onChange={(event) => setVersionLabel(event.target.value)} placeholder="Before the redesign" /></label>
          </div>
          <Button variant="tonal" icon="save" disabled={busy} onClick={async () => {
            setBusy(true);
            try { await saveVersion(versionLabel.trim() || undefined); setVersionLabel(''); toast.push('Snapshot created', 'success'); }
            catch { toast.push('Could not create snapshot', 'error'); }
            finally { setBusy(false); }
          }}>Create snapshot</Button>
        </div>
        <div className="col" style={{ gap: 6 }}>
          {versions.length === 0 ? <span className="small subtle">No snapshots yet.</span> : versions.map((version) => (
            <div key={version.id} className="row" style={{ gap: 8, padding: '8px 10px', borderRadius: 9, border: '1px solid var(--outline)', background: 'var(--surface-1)' }}>
              <Icon name="history" size={14} style={{ color: 'var(--text-3)' }} />
              <div className="col" style={{ gap: 1, flex: 1 }}>
                <span className="small strong">{version.label}</span>
                <span className="tiny subtle">{new Date(version.createdAt).toLocaleString()}</span>
              </div>
              <Button size="sm" variant="outlined" icon="rotate-ccw" disabled={busy} onClick={async () => {
                setBusy(true);
                try { await restoreVersion(version.id); toast.push('Version restored', 'success'); setVersionsOpen(false); }
                catch { toast.push('Restore failed', 'error'); }
                finally { setBusy(false); }
              }}>Restore</Button>
            </div>
          ))}
        </div>
        <Callout tone="warn" icon="triangle">Restoring a snapshot discards changes made after it. Create a snapshot first if you might need them.</Callout>
      </Dialog>
    </div>
  );
}
