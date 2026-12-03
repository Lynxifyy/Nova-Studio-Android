import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { NotificationsMenu } from '../components/AppShell';
import { Avatar, Button, IconButton, MenuButton, Tooltip } from '../components/ui';
import { Icon } from '../lib/icons';
import { useUi } from '../store/ui';
import { useAuth } from '../store/auth';
import { useEditor, type EditorMode } from '../store/editor';

const MODES: { value: EditorMode; label: string; icon: string }[] = [
  { value: 'design', label: 'Design', icon: 'square' },
  { value: 'preview', label: 'Preview', icon: 'smartphone' },
  { value: 'test', label: 'Test', icon: 'play' },
  { value: 'code', label: 'Code', icon: 'code' },
];

const SAVE_LABEL: Record<string, string> = {
  saved: 'All changes saved',
  saving: 'Saving…',
  dirty: 'Unsaved changes',
  offline: 'Offline — queued',
  error: 'Save failed',
};

export function EditorToolbar({
  onExport, onShare, onVersions, onToggleLeft, onToggleRight, leftOpen, rightOpen, onComments,
}: {
  onExport: () => void;
  onShare: () => void;
  onVersions: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  leftOpen: boolean;
  rightOpen: boolean;
  onComments: () => void;
}) {
  const navigate = useNavigate();
  const doc = useEditor((state) => state.doc);
  const project = useEditor((state) => state.project);
  const mode = useEditor((state) => state.mode);
  const setMode = useEditor((state) => state.setMode);
  const saveState = useEditor((state) => state.saveState);
  const collabStatus = useEditor((state) => state.collabStatus);
  const pendingCount = useEditor((state) => state.pendingCount);
  const historyVersion = useEditor((state) => state.historyVersion);
  const history = useEditor((state) => state.history);
  const presence = useEditor((state) => state.presence);
  const me = useAuth((state) => state.user);
  const comments = useEditor((state) => state.comments);
  const capabilities = useEditor((state) => state.capabilities);
  const setProjectName = useEditor((state) => state.setProjectName);
  const saveNow = useEditor((state) => state.saveNow);
  const undo = useEditor((state) => state.undo);
  const redo = useEditor((state) => state.redo);
  const theme = useUi((state) => state.theme);
  const toggleTheme = useUi((state) => state.toggleTheme);
  const setPaletteOpen = useUi((state) => state.setPaletteOpen);
  const setShortcutsOpen = useUi((state) => state.setShortcutsOpen);
  const [name, setName] = useState(doc?.name ?? '');
  const canUndo = historyVersion >= 0 && history.canUndo;
  const canRedo = historyVersion >= 0 && history.canRedo;

  useEffect(() => { setName(doc?.name ?? ''); }, [doc?.name]);

  const openComments = comments.filter((comment) => !comment.resolved).length;
  const collaborators = presence.filter((user) => user.userId !== me?.id);
  const saveTone = collabStatus === 'offline' || saveState === 'offline' ? 'offline' : saveState === 'saving' || saveState === 'dirty' ? 'saving' : saveState === 'error' ? 'offline' : 'saved';

  return (
    <div className="editor-toolbar">
      <Tooltip label="Back to projects">
        <button type="button" className="icon-btn" onClick={() => navigate('/')}><Icon name="chevron-left" size={17} /></button>
      </Tooltip>
      <button type="button" className="icon-btn" onClick={onToggleLeft} title={leftOpen ? 'Hide left panel' : 'Show left panel'}>
        <Icon name={leftOpen ? 'panel-left-close' : 'panel-left'} size={16} />
      </button>
      <div className="project-title">
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => { if (name.trim() && name !== doc?.name) setProjectName(name.trim()); }}
          onKeyDown={(event) => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); }}
          aria-label="Project name"
        />
        <span className="save-status" data-state={saveTone}>
          <span className="dot" />
          {SAVE_LABEL[saveTone] ?? saveState}
          {pendingCount ? ` · ${pendingCount} queued` : ''}
          {collabStatus === 'online' ? ' · live' : ''}
        </span>
      </div>

      <span className="toolbar-sep" />
      <div className="toolbar-group">
        <IconButton icon="undo" label="Undo" size="sm" onClick={undo} disabled={!canUndo || !capabilities.edit} />
        <IconButton icon="redo" label="Redo" size="sm" onClick={redo} disabled={!canRedo || !capabilities.edit} />
      </div>
      <span className="toolbar-sep" />

      <div className="mode-switch">
        {MODES.map((entry) => (
          <button key={entry.value} type="button" data-active={mode === entry.value} data-mode={entry.value} onClick={() => setMode(entry.value)}>
            <Icon name={entry.icon} size={13} /> {entry.label}
          </button>
        ))}
      </div>

      <span className="spacer" />

      {!capabilities.edit ? <span className="chip warning"><Icon name="lock" size={11} /> Read only</span> : null}

      <div className="row" style={{ gap: 2 }}>
        {collaborators.slice(0, 4).map((user) => (
          <Avatar key={user.userId} name={user.name} color={user.color} online title={`${user.name} is editing`} />
        ))}
        {collaborators.length > 4 ? <span className="chip">+{collaborators.length - 4}</span> : null}
      </div>

      <Tooltip label="Command palette (Ctrl K)">
        <button type="button" className="icon-btn" onClick={() => setPaletteOpen(true)}><Icon name="search" size={16} /></button>
      </Tooltip>
      <button type="button" className={`icon-btn ${rightOpen ? 'active' : ''}`} onClick={() => { onComments(); }} title="Comments">
        <span style={{ position: 'relative', display: 'inline-flex' }}>
          <Icon name="comment" size={16} />
          {openComments ? <span style={{ position: 'absolute', top: -4, right: -6, minWidth: 13, height: 13, borderRadius: 999, background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 8, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px' }}>{openComments}</span> : null}
        </span>
      </button>
      <NotificationsMenu />
      <Tooltip label={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
        <button type="button" className="icon-btn" onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sparkles' : 'circle'} size={16} /></button>
      </Tooltip>
      <button type="button" className="icon-btn" onClick={onToggleRight} title={rightOpen ? 'Hide inspector' : 'Show inspector'}>
        <Icon name={rightOpen ? 'panel-right-open' : 'panel-right'} size={16} />
      </button>

      <span className="toolbar-sep" />
      <Button variant="tonal" size="sm" icon="share" onClick={onShare}>Share</Button>
      <Button variant="primary" size="sm" icon="download" onClick={onExport}>Export</Button>
      <MenuButton
        align="end"
        items={[
          { label: 'Save now', icon: 'save', hint: 'Ctrl S', onClick: () => void saveNow() },
          { label: 'Version history', icon: 'history', onClick: onVersions },
          { separator: true },
          { label: 'Keyboard shortcuts', icon: 'code', onClick: () => setShortcutsOpen(true) },
          { label: 'Command palette', icon: 'search', hint: 'Ctrl K', onClick: () => setPaletteOpen(true) },
          { separator: true },
          { label: 'Back to projects', icon: 'folder', onClick: () => navigate('/') },
        ]}
        trigger={({ onClick }) => <IconButton icon="more-horizontal" label="More actions" onClick={onClick} />}
      />
      {project ? <span className="hidden">{project.id}</span> : null}
    </div>
  );
}
