import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { ShareDialog } from '../components/ShareDialog';
import {
  Avatar, Button, Callout, Dialog, EmptyState, Field, IconButton, MenuButton, Select, TextArea, TextInput, useToast,
} from '../components/ui';
import { Icon } from '../lib/icons';
import { ADAPTER_LIST, DEVICE_PRESETS, type FormatId } from '@nova/core';
import { useAuth } from '../store/auth';
import { useDashboard, visibleProjects, type ProjectFilter, type ProjectSort } from '../store/dashboard';
import { api, type ProjectSummary } from '../lib/api';

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

const FORMAT_LABEL: Record<string, string> = Object.fromEntries(ADAPTER_LIST.map((adapter) => [adapter.id, adapter.label]));

export default function DashboardPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const user = useAuth((state) => state.user);
  const store = useDashboard();
  const projects = useMemo(() => visibleProjects(store), [store]);
  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ProjectSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [shareTarget, setShareTarget] = useState<ProjectSummary | null>(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ name: '', description: '', template: 'starter' as 'blank' | 'starter', format: 'compose' as FormatId, device: 'phone-standard' });

  useEffect(() => { void store.refresh(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const importFiles = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setImporting(true);
    try {
      const files = await Promise.all(Array.from(fileList).slice(0, 20).map(async (file) => ({ path: file.name, content: await file.text() })));
      const result = await api.projects.import({ files });
      toast.push(result.approximate ? `Imported with ${result.warnings.length} approximation warning(s)` : 'Project imported', result.approximate ? 'info' : 'success');
      navigate(`/p/${result.project.id}`);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Import failed', 'error');
    } finally {
      setImporting(false);
      if (importInput.current) importInput.current.value = '';
    }
  };

  useEffect(() => {
    const onNotification = () => { void store.refreshNotifications(); };
    window.addEventListener('nova:notification', onNotification);
    return () => window.removeEventListener('nova:notification', onNotification);
  }, [store]);

  const create = async () => {
    if (!form.name.trim()) return;
    setCreating(true);
    const project = await store.createProject({ name: form.name.trim(), description: form.description.trim(), template: form.template, format: form.format });
    setCreating(false);
    if (project) {
      setCreateOpen(false);
      setForm({ name: '', description: '', template: 'starter', format: 'compose', device: 'phone-standard' });
      navigate(`/p/${project.id}`);
    } else {
      toast.push(store.error ?? 'Could not create project', 'error');
    }
  };

  const favorites = store.projects.filter((project) => project.favorite && !project.archived);
  const recent = [...store.projects].filter((project) => !project.archived).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, 4);

  return (
    <AppShell active="projects">
      <div className="page-inner dash-page">
        <div className="dash-hero">
          <div>
            <h1>Welcome back, {user?.displayName?.split(' ')[0] ?? 'designer'}.</h1>
            <p>Design once in the canonical document, preview on any device, and export production code for every supported format.</p>
          </div>
          <div className="dash-actions">
            <Button variant="outlined" icon="play" onClick={() => { if (recent[0]) navigate(`/p/${recent[0].id}`); else setCreateOpen(true); }}>
              {recent[0] ? 'Continue' : 'Get started'}
            </Button>
            <input ref={importInput} type="file" accept=".json,.html,application/json,text/html" multiple hidden onChange={(event) => void importFiles(event.target.files)} />
            <Button variant="outlined" icon="upload" disabled={importing} onClick={() => importInput.current?.click()}>{importing ? 'Importing…' : 'Import'}</Button>
            <Button variant="primary" icon="plus" onClick={() => setCreateOpen(true)}>New project</Button>
          </div>
        </div>

        {store.invitations.length > 0 ? (
          <div className="col" style={{ gap: 8, marginBottom: 22 }}>
            {store.invitations.map((invitation) => (
              <div key={invitation.id} className="callout info" style={{ alignItems: 'center' }}>
                <Icon name="mail" size={16} style={{ flex: '0 0 auto' }} />
                <div className="grow">
                  <span className="strong">{invitation.inviter?.displayName ?? 'Someone'}</span> invited you to <span className="strong">{invitation.projectName}</span> as {invitation.role}.
                  {invitation.message ? <div className="tiny" style={{ opacity: 0.8, marginTop: 2 }}>“{invitation.message}”</div> : null}
                </div>
                <Button size="sm" variant="primary" onClick={() => void store.acceptInvitation(invitation.id).then(() => toast.push('Invitation accepted', 'success'))}>Accept</Button>
                <Button size="sm" variant="ghost" onClick={() => void store.declineInvitation(invitation.id)}>Decline</Button>
              </div>
            ))}
          </div>
        ) : null}

        <div className="dash-toolbar">
          <div className="search-box">
            <Icon name="search" size={15} style={{ color: 'var(--text-3)' }} />
            <input value={store.query} onChange={(event) => store.setQuery(event.target.value)} placeholder="Search projects, formats, descriptions…" aria-label="Search projects" />
          </div>
          <div className="segmented">
            {([
              ['all', 'All'],
              ['favorites', 'Favorites'],
              ['shared', 'Shared with me'],
              ['recent', 'Recent'],
              ['archived', 'Archived'],
            ] as [ProjectFilter, string][]).map(([value, label]) => (
              <button key={value} type="button" data-active={store.filter === value} onClick={() => store.setFilter(value)}>{label}</button>
            ))}
          </div>
          <span className="spacer" />
          <div className="row" style={{ gap: 6 }}>
            <Icon name="list" size={14} style={{ color: 'var(--text-3)' }} />
            <select className="select" style={{ width: 150, height: 34 }} value={store.sort} onChange={(event) => store.setSort(event.target.value as ProjectSort)} aria-label="Sort projects">
              <option value="updated">Last edited</option>
              <option value="created">Newest</option>
              <option value="name">Name</option>
              <option value="format">Format</option>
            </select>
          </div>
        </div>

        {store.error ? <Callout tone="danger" icon="x">{store.error}</Callout> : null}

        {projects.length === 0 && !store.loading ? (
          <EmptyState
            icon="folder"
            title={store.query ? 'No projects match that search' : 'Create your first project'}
            description={store.query ? 'Try a different name, format or description.' : 'Start from a blank canvas or a starter project with glassmorphism, navigation and device-aware layout already wired up.'}
            action={<Button variant="primary" icon="plus" onClick={() => setCreateOpen(true)}>New project</Button>}
          />
        ) : (
          <div className="project-grid">
            {projects.map((project) => (
              <div key={project.id} className="project-card" role="button" tabIndex={0}
                onClick={() => navigate(`/p/${project.id}`)}
                onKeyDown={(event) => { if (event.key === 'Enter') navigate(`/p/${project.id}`); }}>
                <div className="project-thumb">
                  {project.thumbnail ? <img src={project.thumbnail} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }} /> : (
                    <div className="thumb-frame"><i /><i /><span className="thumb-block" /><i /><i /></div>
                  )}
                  <span className="chip primary badge">{FORMAT_LABEL[project.format] ?? project.format}</span>
                  <button type="button" className="icon-btn sm fav" data-on={project.favorite} aria-label="Favorite"
                    onClick={(event) => { event.stopPropagation(); void store.updateProject(project.id, { favorite: !project.favorite }); }}>
                    <Icon name="star" size={14} />
                  </button>
                </div>
                <div className="project-body">
                  <div className="project-name">
                    {project.name}
                    {project.archived ? <span className="chip">Archived</span> : null}
                  </div>
                  <div className="project-meta">
                    <Icon name="history" size={11} />
                    {relativeTime(project.updatedAt)}
                    <span>·</span>
                    <Icon name="users" size={11} />
                    {project.role === 'owner' ? 'You' : project.ownerName}
                    {project.collaboratorCount ? <span>+{project.collaboratorCount}</span> : null}
                    {project.hasCollaboratorsOnline ? <span className="badge-dot" title="Collaborators online" /> : null}
                  </div>
                  <div className="project-foot" onClick={(event) => event.stopPropagation()}>
                    <div className="avatars">
                      <Avatar name={project.ownerName} color="#4c8dff" />
                      {project.collaboratorCount > 0 ? <Avatar name={`+${project.collaboratorCount}`} color="#2a3140" /> : null}
                    </div>
                    <MenuButton
                      align="end"
                      items={[
                        { label: 'Open', icon: 'arrow-up-right', onClick: () => navigate(`/p/${project.id}`) },
                        { label: 'Share', icon: 'share', onClick: () => setShareTarget(project) },
                        { label: 'Rename', icon: 'text-cursor', onClick: () => setRenameTarget(project) },
                        { label: 'Duplicate', icon: 'copy', onClick: () => void store.duplicateProject(project.id).then((copy) => { if (copy) toast.push('Project duplicated', 'success'); }) },
                        { separator: true },
                        { label: project.favorite ? 'Remove favorite' : 'Add favorite', icon: 'star', onClick: () => void store.updateProject(project.id, { favorite: !project.favorite }) },
                        { label: project.archived ? 'Unarchive' : 'Archive', icon: 'folder', onClick: () => void store.updateProject(project.id, { archived: !project.archived }) },
                        { separator: true },
                        { label: 'Delete', icon: 'trash', danger: true, onClick: () => setDeleteTarget(project) },
                      ]}
                      trigger={({ onClick }) => <IconButton icon="more-horizontal" label="Project actions" size="sm" onClick={onClick} />}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {favorites.length > 0 ? (
          <>
            <div className="section-head"><h2>Favorites</h2><span className="tiny subtle">{favorites.length}</span></div>
            <div className="project-grid">
              {favorites.slice(0, 4).map((project) => (
                <button key={project.id} type="button" className="btn btn-outlined" style={{ justifyContent: 'flex-start', height: 44 }} onClick={() => navigate(`/p/${project.id}`)}>
                  <Icon name="star" size={14} style={{ color: 'var(--warning)' }} />
                  <span className="truncate">{project.name}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New project"
        description="Pick a starting point. You can switch target formats at any time."
        width="wide"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button variant="primary" icon="plus" onClick={() => void create()} disabled={creating || !form.name.trim()}>{creating ? <span className="spinner" /> : null} Create project</Button></>}
      >
        <Field label="Project name">
          <TextInput autoFocus value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Checkout flow" maxLength={80} />
        </Field>
        <Field label="Description">
          <TextArea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What are you building?" style={{ minHeight: 64 }} maxLength={400} />
        </Field>
        <div className="field-grid">
          <Field label="Target format">
            <Select
              value={form.format}
              onChange={(value) => setForm({ ...form, format: value as FormatId })}
              options={ADAPTER_LIST.map((adapter) => ({ value: adapter.id, label: adapter.label }))}
            />
          </Field>
          <Field label="Base device">
            <Select
              value={form.device}
              onChange={(value) => setForm({ ...form, device: value })}
              options={DEVICE_PRESETS.map((device) => ({ value: device.presetId, label: `${device.name} · ${device.width}×${device.height}` }))}
            />
          </Field>
        </div>
        <div className="field">
          <label>Template</label>
          <div className="col" style={{ gap: 8 }}>
            {([
              ['starter', 'Starter project', 'Two screens, glass cards, navigation, inputs and interactions already wired.'],
              ['blank', 'Blank canvas', 'One empty screen sized to your base device.'],
            ] as const).map(([value, name, description]) => (
              <button key={value} type="button" className="export-option" data-selected={form.template === value} onClick={() => setForm({ ...form, template: value })} style={{ textAlign: 'left' }}>
                <span className="opt-icon"><Icon name={value === 'starter' ? 'sparkles' : 'square'} size={16} /></span>
                <span className="opt-info"><span className="name">{name}</span><span className="desc">{description}</span></span>
                {form.template === value ? <Icon name="check" size={16} style={{ color: 'var(--primary)' }} /> : null}
              </button>
            ))}
          </div>
        </div>
      </Dialog>

      <Dialog
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename project"
        footer={<><Button variant="ghost" onClick={() => setRenameTarget(null)}>Cancel</Button><Button variant="primary" onClick={() => { if (renameTarget) { void store.updateProject(renameTarget.id, { name: renameTarget.name }); setRenameTarget(null); } }}>Save</Button></>}
      >
        {renameTarget ? (
          <Field label="Name">
            <TextInput autoFocus value={renameTarget.name} onChange={(event) => setRenameTarget({ ...renameTarget, name: event.target.value })} maxLength={80} />
          </Field>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete project?"
        description="This removes the project for every collaborator and cannot be undone."
        width="narrow"
        footer={<><Button variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Button><Button variant="danger" icon="trash" onClick={() => { if (deleteTarget) { void store.deleteProject(deleteTarget.id); toast.push('Project deleted'); setDeleteTarget(null); } }}>Delete</Button></>}
      >
        {deleteTarget ? <p className="small muted">“{deleteTarget.name}” will be permanently deleted.</p> : null}
      </Dialog>

      {shareTarget ? <ShareDialog projectId={shareTarget.id} projectName={shareTarget.name} open onClose={() => setShareTarget(null)} /> : null}
    </AppShell>
  );
}
