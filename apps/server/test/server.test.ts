import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import WebSocket from 'ws';
import { openDatabase } from '../src/db.js';
import { createApp, type AppBundle } from '../src/app.js';
import { createStarterDocument } from '@nova/core';

let bundle: AppBundle;
let base = '';
let exportDir = '';

interface Session { token: string; user: { id: string; username: string; displayName: string } }

async function api(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<{ status: number; body: any }> {
  const response = await fetch(`${base}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body };
}

async function register(username: string): Promise<Session> {
  const res = await api('/api/auth/register', {
    method: 'POST',
    body: {
      email: `${username}@example.com`,
      username,
      displayName: username.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      password: 'correct horse battery',
    },
  });
  expect(res.status).toBe(201);
  return res.body;
}

async function createProject(token: string, name = 'Test Project'): Promise<any> {
  const res = await api('/api/projects', { method: 'POST', token, body: { name, template: 'starter' } });
  expect(res.status).toBe(201);
  return res.body.project;
}

function waitForMessage(ws: WebSocket, predicate: (msg: any) => boolean, timeout = 4000): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for websocket message')), timeout);
    const handler = (raw: WebSocket.RawData) => {
      const msg = JSON.parse(String(raw));
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(msg);
      }
    };
    ws.on('message', handler);
  });
}

beforeAll(async () => {
  exportDir = mkdtempSync(join(tmpdir(), 'nova-exports-'));
  const db = openDatabase(':memory:');
  bundle = createApp({
    db,
    secret: 'test-secret-key',
    exportDir,
    webOrigin: 'http://localhost:12000',
    corsOrigin: '*',
    previewsEnabled: false,
    rateLimit: false,
  });
  await new Promise<void>((resolve) => bundle.server.listen(0, resolve));
  const address = bundle.server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await bundle.close();
  rmSync(exportDir, { recursive: true, force: true });
});

describe('health and authentication', () => {
  it('reports health', async () => {
    const res = await api('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('registers, logs in and returns the current user', async () => {
    const session = await register('alice');
    expect(session.token).toBeTruthy();
    expect(session.user.username).toBe('alice');

    const login = await api('/api/auth/login', { method: 'POST', body: { email: 'alice@example.com', password: 'correct horse battery' } });
    expect(login.status).toBe(200);
    expect(login.body.user.username).toBe('alice');

    const me = await api('/api/auth/me', { token: session.token });
    expect(me.status).toBe(200);
    expect(me.body.user.displayName).toBe('Alice');
  });

  it('rejects duplicate usernames and bad passwords', async () => {
    const dup = await api('/api/auth/register', {
      method: 'POST',
      body: { email: 'other@example.com', username: 'alice', displayName: 'Other', password: 'another password' },
    });
    expect(dup.status).toBe(409);
    const bad = await api('/api/auth/login', { method: 'POST', body: { email: 'alice@example.com', password: 'wrong' } });
    expect(bad.status).toBe(401);
  });

  it('rejects unauthenticated project access', async () => {
    const res = await api('/api/projects');
    expect(res.status).toBe(401);
  });

  it('exposes provider availability without faking Proton', async () => {
    const res = await api('/api/auth/providers');
    expect(res.status).toBe(200);
    const proton = res.body.providers.find((p: any) => p.provider === 'proton');
    expect(proton.configured).toBe(false);
    expect(proton.reason.toLowerCase()).toContain('oauth');
  });
});

describe('projects', () => {
  it('creates, lists, opens and deletes projects', async () => {
    const alice = await register('alice2');
    const project = await createProject(alice.token, 'Dashboard');
    expect(project.name).toBe('Dashboard');

    const list = await api('/api/projects', { token: alice.token });
    expect(list.body.projects).toHaveLength(1);

    const detail = await api(`/api/projects/${project.id}`, { token: alice.token });
    expect(detail.status).toBe(200);
    expect(detail.body.project.doc.screens.length).toBeGreaterThan(1);
    expect(detail.body.capabilities.edit).toBe(true);
    expect(detail.body.members).toEqual([]);

    const removed = await api(`/api/projects/${project.id}`, { method: 'DELETE', token: alice.token });
    expect(removed.status).toBe(200);
    const gone = await api(`/api/projects/${project.id}`, { token: alice.token });
    expect(gone.status).toBe(404);
  });

  it('duplicates a project with a new id', async () => {
    const alice = await register('alice3');
    const project = await createProject(alice.token, 'Original');
    const copy = await api(`/api/projects/${project.id}/duplicate`, { method: 'POST', token: alice.token });
    expect(copy.status).toBe(201);
    expect(copy.body.project.id).not.toBe(project.id);
    expect(copy.body.project.name).toContain('copy');
  });

  it('syncs document operations over REST', async () => {
    const alice = await register('alice4');
    const project = await createProject(alice.token, 'Sync');
    const detail = await api(`/api/projects/${project.id}`, { token: alice.token });
    const screenId = detail.body.project.doc.screens[0].id;
    const op = {
      k: 'doc.set', path: 'tokens.colors.primary', value: '#ff0055', clock: { l: 99, s: 'client-a' },
    };
    const sync = await api(`/api/projects/${project.id}/sync`, { method: 'POST', token: alice.token, body: { ops: [op], baseRev: 0 } });
    expect(sync.status).toBe(200);
    const after = await api(`/api/projects/${project.id}`, { token: alice.token });
    expect(after.body.project.doc.tokens.colors.primary).toBe('#ff0055');
    expect(screenId).toBeTruthy();
  });

  it('rejects unknown users and non-members', async () => {
    const alice = await register('alice5');
    const mallory = await register('mallory5');
    const project = await createProject(alice.token, 'Private');
    const res = await api(`/api/projects/${project.id}`, { token: mallory.token });
    expect(res.status).toBe(404);
  });
});

describe('collaboration permissions', () => {
  it('invites a user, who accepts and can then edit', async () => {
    const owner = await register('owner1');
    const editor = await register('editor1');
    const project = await createProject(owner.token, 'Shared');

    const invite = await api(`/api/projects/${project.id}/invitations`, {
      method: 'POST',
      token: owner.token,
      body: { identifier: 'editor1', role: 'editor', message: 'Join us' },
    });
    expect(invite.status).toBe(201);

    const inbox = await api('/api/invitations', { token: editor.token });
    expect(inbox.body.invitations).toHaveLength(1);
    expect(inbox.body.invitations[0].projectName).toBe('Shared');

    const accepted = await api(`/api/invitations/${inbox.body.invitations[0].id}/accept`, { method: 'POST', token: editor.token });
    expect(accepted.status).toBe(200);

    const editorView = await api(`/api/projects/${project.id}`, { token: editor.token });
    expect(editorView.status).toBe(200);
    expect(editorView.body.project.role).toBe('editor');
    expect(editorView.body.capabilities.edit).toBe(true);
    expect(editorView.body.capabilities.manage).toBe(false);

    const sync = await api(`/api/projects/${project.id}/sync`, {
      method: 'POST', token: editor.token,
      body: { ops: [{ k: 'doc.set', path: 'meta.tags', value: ['edited'], clock: { l: 120, s: 'editor' } }] },
    });
    expect(sync.status).toBe(200);
  });

  it('enforces viewer read-only access on the server', async () => {
    const owner = await register('owner2');
    const viewer = await register('viewer2');
    const project = await createProject(owner.token, 'View only');
    await api(`/api/projects/${project.id}/invitations`, {
      method: 'POST', token: owner.token, body: { identifier: 'viewer2', role: 'viewer' },
    });
    const inbox = await api('/api/invitations', { token: viewer.token });
    await api(`/api/invitations/${inbox.body.invitations[0].id}/accept`, { method: 'POST', token: viewer.token });

    const view = await api(`/api/projects/${project.id}`, { token: viewer.token });
    expect(view.status).toBe(200);
    expect(view.body.capabilities.edit).toBe(false);

    const write = await api(`/api/projects/${project.id}/sync`, {
      method: 'POST', token: viewer.token, body: { ops: [] },
    });
    expect(write.status).toBe(403);

    const invite = await api(`/api/projects/${project.id}/invitations`, {
      method: 'POST', token: viewer.token, body: { identifier: 'someone', role: 'viewer' },
    });
    expect(invite.status).toBe(403);
  });

  it('prevents admins from granting equal roles and changing ownership', async () => {
    const owner = await register('owner3');
    const admin = await register('admin3');
    const target = await register('target3');
    const project = await createProject(owner.token, 'Admin rules');
    await api(`/api/projects/${project.id}/invitations`, { method: 'POST', token: owner.token, body: { identifier: 'admin3', role: 'admin' } });
    await api(`/api/projects/${project.id}/invitations`, { method: 'POST', token: owner.token, body: { identifier: 'target3', role: 'viewer' } });
    for (const username of ['admin3', 'target3']) {
      const user = username === 'admin3' ? admin : target;
      const inbox = await api('/api/invitations', { token: user.token });
      await api(`/api/invitations/${inbox.body.invitations[0].id}/accept`, { method: 'POST', token: user.token });
    }
    const promote = await api(`/api/projects/${project.id}/members/${target.user.id}`, { method: 'PATCH', token: admin.token, body: { role: 'admin' } });
    expect(promote.status).toBe(403);
    const ownerChange = await api(`/api/projects/${project.id}/members/${owner.user.id}`, { method: 'PATCH', token: admin.token, body: { role: 'viewer' } });
    expect(ownerChange.status).toBe(400);
  });

  it('revokes access and notifies the removed collaborator', async () => {
    const owner = await register('owner4');
    const member = await register('member4');
    const project = await createProject(owner.token, 'Revoke');
    await api(`/api/projects/${project.id}/invitations`, { method: 'POST', token: owner.token, body: { identifier: 'member4', role: 'editor' } });
    const inbox = await api('/api/invitations', { token: member.token });
    await api(`/api/invitations/${inbox.body.invitations[0].id}/accept`, { method: 'POST', token: member.token });

    const removed = await api(`/api/projects/${project.id}/members/${member.user.id}`, { method: 'DELETE', token: owner.token });
    expect(removed.status).toBe(200);
    const access = await api(`/api/projects/${project.id}`, { token: member.token });
    expect(access.status).toBe(404);
    const notifications = await api('/api/notifications', { token: member.token });
    expect(notifications.body.notifications.some((n: any) => n.type === 'access_revoked')).toBe(true);
  });

  it('joins through an invite link with the link role', async () => {
    const owner = await register('owner5');
    const guest = await register('guest5');
    const project = await createProject(owner.token, 'Link share');
    const link = await api(`/api/projects/${project.id}/share-links`, { method: 'POST', token: owner.token, body: { role: 'commenter' } });
    expect(link.status).toBe(201);
    const joined = await api(`/api/share/${link.body.link.token}/join`, { method: 'POST', token: guest.token });
    expect(joined.status).toBe(200);
    expect(joined.body.role).toBe('commenter');
    const view = await api(`/api/projects/${project.id}`, { token: guest.token });
    expect(view.body.capabilities.comment).toBe(true);
    expect(view.body.capabilities.edit).toBe(false);
  });

  it('finds users by username and respects discovery', async () => {
    await register('searchme');
    const alice = await register('searcher');
    const res = await api('/api/users/search?q=search', { token: alice.token });
    expect(res.status).toBe(200);
    expect(res.body.users.some((u: any) => u.username === 'searchme')).toBe(true);
    expect(res.body.users.every((u: any) => !('email' in u))).toBe(true);
  });
});

describe('comments and notifications', () => {
  it('creates comments, replies, resolves and broadcasts notifications', async () => {
    const owner = await register('commentowner');
    const editor = await register('commenteditor');
    const project = await createProject(owner.token, 'Comments');
    await api(`/api/projects/${project.id}/invitations`, { method: 'POST', token: owner.token, body: { identifier: 'commenteditor', role: 'editor' } });
    const inbox = await api('/api/invitations', { token: editor.token });
    await api(`/api/invitations/${inbox.body.invitations[0].id}/accept`, { method: 'POST', token: editor.token });

    const created = await api(`/api/projects/${project.id}/comments`, {
      method: 'POST', token: editor.token, body: { body: '@commentowner this button needs more contrast', nodeId: 'node-1' },
    });
    expect(created.status).toBe(201);
    const commentId = created.body.comment.id;

    const reply = await api(`/api/projects/${project.id}/comments`, {
      method: 'POST', token: owner.token, body: { body: 'Agreed', parentId: commentId },
    });
    expect(reply.status).toBe(201);

    const list = await api(`/api/projects/${project.id}/comments`, { token: owner.token });
    expect(list.body.comments).toHaveLength(2);

    const resolved = await api(`/api/projects/${project.id}/comments/${commentId}`, { method: 'PATCH', token: owner.token, body: { resolved: true } });
    expect(resolved.body.comment.resolved).toBe(true);

    const notifications = await api('/api/notifications', { token: owner.token });
    expect(notifications.body.notifications.some((n: any) => n.type === 'comment')).toBe(true);
    expect(notifications.body.notifications.some((n: any) => n.type === 'mention')).toBe(true);
  });

  it('lets a commenter comment but not edit the document', async () => {
    const owner = await register('cowner');
    const commenter = await register('cperson');
    const project = await createProject(owner.token, 'Comment only');
    await api(`/api/projects/${project.id}/invitations`, { method: 'POST', token: owner.token, body: { identifier: 'cperson', role: 'commenter' } });
    const inbox = await api('/api/invitations', { token: commenter.token });
    await api(`/api/invitations/${inbox.body.invitations[0].id}/accept`, { method: 'POST', token: commenter.token });

    const comment = await api(`/api/projects/${project.id}/comments`, { method: 'POST', token: commenter.token, body: { body: 'Nice' } });
    expect(comment.status).toBe(201);
    const edit = await api(`/api/projects/${project.id}/sync`, { method: 'POST', token: commenter.token, body: { ops: [] } });
    expect(edit.status).toBe(403);
  });
});

describe('versions', () => {
  it('creates and restores a snapshot', async () => {
    const owner = await register('versioner');
    const project = await createProject(owner.token, 'History');
    const snapshot = await api(`/api/projects/${project.id}/versions`, { method: 'POST', token: owner.token, body: { label: 'Before change' } });
    expect(snapshot.status).toBe(201);

    await api(`/api/projects/${project.id}/sync`, {
      method: 'POST', token: owner.token,
      body: { ops: [{ k: 'doc.set', path: 'name', value: 'Changed', clock: { l: 200, s: 'x' } }] },
    });
    const changed = await api(`/api/projects/${project.id}`, { token: owner.token });
    expect(changed.body.project.doc.name).toBe('Changed');

    const restore = await api(`/api/projects/${project.id}/versions/${snapshot.body.version.id}/restore`, { method: 'POST', token: owner.token });
    expect(restore.status).toBe(200);
    const restored = await api(`/api/projects/${project.id}`, { token: owner.token });
    expect(restored.body.project.doc.name).toBe('History');
  });
});

describe('export', () => {
  it('produces a ZIP with code, project metadata, documentation and manifest', async () => {
    const owner = await register('exporter');
    const project = await createProject(owner.token, 'Export Test');
    const started = await api(`/api/projects/${project.id}/exports`, {
      method: 'POST', token: owner.token,
      body: { format: 'html', includePreviews: false, includeAssets: true, includeDocumentation: true, exportName: 'Export Test' },
    });
    expect(started.status).toBe(202);
    const jobId = started.body.job.id;

    let job: any = null;
    for (let i = 0; i < 40; i++) {
      const poll = await api(`/api/exports/${jobId}`, { token: owner.token });
      job = poll.body.job;
      if (job.status === 'done' || job.status === 'error') break;
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(job.status).toBe('done');
    expect(job.sizeBytes).toBeGreaterThan(1000);

    const download = await fetch(`${base}/api/exports/${jobId}/download`, { headers: { Authorization: `Bearer ${owner.token}` } });
    expect(download.status).toBe(200);
    const buffer = new Uint8Array(await download.arrayBuffer());
    const files = unzipSync(buffer);
    const names = Object.keys(files);
    const root = names[0].split('/')[0];
    expect(root.startsWith('NOVA_')).toBe(true);
    expect(names).toContain(`${root}/code/src/index.html`);
    expect(names).toContain(`${root}/project/ui_document.json`);
    expect(names).toContain(`${root}/project/design_tokens.json`);
    expect(names).toContain(`${root}/documentation/project_overview.md`);
    expect(names).toContain(`${root}/NOVA_EXPORT_MANIFEST.json`);
    const manifest = JSON.parse(strFromU8(files[`${root}/NOVA_EXPORT_MANIFEST.json`]));
    expect(manifest.format).toBe('html');
    expect(manifest.files.length).toBeGreaterThan(5);
    expect(manifest.totals.bytes).toBeGreaterThan(0);
    const html = strFromU8(files[`${root}/code/src/index.html`]);
    expect(html).toContain('nv-screen');
  });

  it('blocks export for a viewer when project policy forbids it', async () => {
    const owner = await register('policyowner');
    const viewer = await register('policyviewer');
    const project = await createProject(owner.token, 'Policy');
    await api(`/api/projects/${project.id}/invitations`, { method: 'POST', token: owner.token, body: { identifier: 'policyviewer', role: 'viewer' } });
    const inbox = await api('/api/invitations', { token: viewer.token });
    await api(`/api/invitations/${inbox.body.invitations[0].id}/accept`, { method: 'POST', token: viewer.token });
    const res = await api(`/api/projects/${project.id}/exports`, { method: 'POST', token: viewer.token, body: { format: 'json' } });
    expect(res.status).toBe(403);
  });
});

describe('import', () => {
  it('creates a project from a JSON UI document', async () => {
    const owner = await register('importer');
    const doc = createStarterDocument('Imported storefront');
    const res = await api('/api/projects/import', {
      method: 'POST', token: owner.token,
      body: { files: [{ path: 'ui_document.json', content: JSON.stringify(doc) }] },
    });
    expect(res.status).toBe(201);
    expect(res.body.project.name).toBe('Imported storefront');
    const detail = await api(`/api/projects/${res.body.project.id}`, { token: owner.token });
    expect(detail.status).toBe(200);
    expect(detail.body.project.doc.screens.length).toBe(doc.screens.length);
  });

  it('rejects malformed documents instead of creating an empty project', async () => {
    const owner = await register('badimport');
    const res = await api('/api/projects/import', {
      method: 'POST', token: owner.token,
      body: { files: [{ path: 'broken.json', content: '{not json' }] },
    });
    expect(res.status).toBe(400);
    const list = await api('/api/projects', { token: owner.token });
    expect(list.body.projects.length).toBe(0);
  });
});

describe('assets', () => {
  it('accepts image uploads and serves them with hardening headers', async () => {
    const owner = await register('assetowner');
    const project = await createProject(owner.token, 'Asset project');
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const created = await api(`/api/projects/${project.id}/assets`, {
      method: 'POST', token: owner.token, body: { name: 'dot.png', mime: 'image/png', dataBase64: png },
    });
    expect(created.status).toBe(201);
    const response = await fetch(`${base}/api/projects/${project.id}/assets/${created.body.asset.id}`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('image/png');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toContain('sandbox');
  });

  it('rejects executable or unknown asset types', async () => {
    const owner = await register('assetguard');
    const project = await createProject(owner.token, 'Asset guard');
    const res = await api(`/api/projects/${project.id}/assets`, {
      method: 'POST', token: owner.token, body: { name: 'evil.html', mime: 'text/html', dataBase64: 'PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==' },
    });
    expect(res.status).toBe(400);
  });
});

describe('real-time collaboration', () => {
  it('broadcasts ops and presence between two connected collaborators', async () => {
    const owner = await register('rtowner');
    const partner = await register('rtpartner');
    const project = await createProject(owner.token, 'Realtime');
    await api(`/api/projects/${project.id}/invitations`, { method: 'POST', token: owner.token, body: { identifier: 'rtpartner', role: 'editor' } });
    const inbox = await api('/api/invitations', { token: partner.token });
    await api(`/api/invitations/${inbox.body.invitations[0].id}/accept`, { method: 'POST', token: partner.token });

    const wsUrl = `${base.replace('http', 'ws')}/ws`;
    const a = new WebSocket(wsUrl);
    const b = new WebSocket(wsUrl);
    await Promise.all([
      new Promise<void>((resolve) => a.on('open', () => resolve())),
      new Promise<void>((resolve) => b.on('open', () => resolve())),
    ]);

    a.send(JSON.stringify({ type: 'join', projectId: project.id, token: owner.token }));
    const initA = await waitForMessage(a, (m) => m.type === 'init');
    expect(initA.role).toBe('owner');
    expect(initA.doc.screens.length).toBeGreaterThan(0);

    b.send(JSON.stringify({ type: 'join', projectId: project.id, token: partner.token }));
    const initB = await waitForMessage(b, (m) => m.type === 'init');
    expect(initB.role).toBe('editor');

    const presence = await waitForMessage(a, (m) => m.type === 'presence' && m.users.length === 2);
    expect(presence.users).toHaveLength(2);

    const op = { k: 'doc.set', path: 'tokens.colors.accent', value: '#00ffaa', clock: { l: 500, s: 'rtowner' } };
    const received = waitForMessage(b, (m) => m.type === 'ops');
    a.send(JSON.stringify({ type: 'ops', ops: [op] }));
    const message = await received;
    expect(message.ops[0].value).toBe('#00ffaa');

    const detail = await api(`/api/projects/${project.id}`, { token: partner.token });
    expect(detail.body.project.doc.tokens.colors.accent).toBe('#00ffaa');

    a.close();
    b.close();
    await new Promise((r) => setTimeout(r, 100));
  });

  it('rejects malformed node trees in websocket ops', async () => {
    const owner = await register('treeowner');
    const project = await createProject(owner.token, 'Tree validation');
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`);
    await new Promise<void>((resolve) => ws.on('open', () => resolve()));
    ws.send(JSON.stringify({ type: 'join', projectId: project.id, token: owner.token }));
    const init = await waitForMessage(ws, (m) => m.type === 'init');
    const screenId = init.doc.screens[0].id;

    const ack = waitForMessage(ws, (m) => m.type === 'ack');
    ws.send(JSON.stringify({
      type: 'ops',
      ops: [
        { k: 'node.add', id: 'bad_node', screenId, parentId: null, order: 'a0', node: { id: 'bad_node', type: 'text', children: 'not-an-array' }, clock: { l: 1, s: 'treeowner' } },
        { k: 'doc.set', path: 'tokens.colors.accent', value: '#123456', clock: { l: 2, s: 'treeowner' } },
      ],
    }));
    const result = await ack;
    expect(result.count).toBe(1);
    const detail = await api(`/api/projects/${project.id}`, { token: owner.token });
    expect(detail.body.project.doc.tokens.colors.accent).toBe('#123456');
    expect(JSON.stringify(detail.body.project.doc)).not.toContain('bad_node');
    ws.close();
  });

  it('rejects websocket joins without a valid token', async () => {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`);
    await new Promise<void>((resolve) => ws.on('open', () => resolve()));
    ws.send(JSON.stringify({ type: 'join', projectId: 'prj_nope', token: 'invalid' }));
    const error = await waitForMessage(ws, (m) => m.type === 'error');
    expect(error.code).toBe('auth');
    ws.close();
  });

  it('refuses ops from a viewer', async () => {
    const owner = await register('wsowner');
    const viewer = await register('wsviewer');
    const project = await createProject(owner.token, 'Read only WS');
    await api(`/api/projects/${project.id}/invitations`, { method: 'POST', token: owner.token, body: { identifier: 'wsviewer', role: 'viewer' } });
    const inbox = await api('/api/invitations', { token: viewer.token });
    await api(`/api/invitations/${inbox.body.invitations[0].id}/accept`, { method: 'POST', token: viewer.token });
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`);
    await new Promise<void>((resolve) => ws.on('open', () => resolve()));
    ws.send(JSON.stringify({ type: 'join', projectId: project.id, token: viewer.token }));
    await waitForMessage(ws, (m) => m.type === 'init');
    ws.send(JSON.stringify({ type: 'ops', ops: [{ k: 'doc.set', path: 'name', value: 'hack', clock: { l: 1, s: 'v' } }] }));
    const error = await waitForMessage(ws, (m) => m.type === 'error');
    expect(error.code).toBe('read-only');
    ws.close();
  });
});
