import type { Db } from './db.js';
import { id, now } from './db.js';
import { hashPassword, userFromRow, type AuthUser } from './auth.js';
import type { Role } from './permissions.js';
import type { NovaDocument } from '@nova/core';

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  bio: string;
  provider: string;
}

export function publicUser(row: Record<string, unknown>): PublicUser {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    avatarColor: String(row.avatar_color ?? '#4c8dff'),
    bio: String(row.bio ?? ''),
    provider: String(row.provider ?? 'password'),
  };
}

export function createUser(db: Db, input: {
  email?: string | null;
  username: string;
  displayName: string;
  password?: string;
  provider?: string;
  providerId?: string;
  bio?: string;
}): AuthUser {
  const userId = id('usr');
  const colors = ['#4c8dff', '#8b5cf6', '#22d3ee', '#4ade80', '#f472b6', '#fbbf24'];
  const avatarColor = colors[Math.floor(Math.random() * colors.length)];
  db.prepare(`INSERT INTO users (id, email, username, display_name, password_hash, provider, provider_id, avatar_color, bio, discoverable, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`).run(
    userId,
    input.email ?? null,
    input.username,
    input.displayName,
    input.password ? hashPassword(input.password) : null,
    input.provider ?? 'password',
    input.providerId ?? null,
    avatarColor,
    input.bio ?? '',
    now(),
  );
  return {
    id: userId,
    email: input.email ?? null,
    username: input.username,
    displayName: input.displayName,
    provider: input.provider ?? 'password',
    avatarColor,
    discoverable: true,
  };
}

export function findUserByEmail(db: Db, email: string): Record<string, unknown> | undefined {
  return db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email) as Record<string, unknown> | undefined;
}

export function findUserByUsername(db: Db, username: string): Record<string, unknown> | undefined {
  return db.prepare('SELECT * FROM users WHERE lower(username) = lower(?)').get(username) as Record<string, unknown> | undefined;
}

export function findByProvider(db: Db, provider: string, providerId: string): Record<string, unknown> | undefined {
  return db.prepare('SELECT * FROM users WHERE provider = ? AND provider_id = ?').get(provider, providerId) as
    | Record<string, unknown>
    | undefined;
}

export function searchUsers(db: Db, query: string, requesterId: string): PublicUser[] {
  const q = query.trim();
  if (!q) return [];
  const like = `%${q}%`;
  const rows = db.prepare(`SELECT * FROM users
    WHERE (lower(username) LIKE lower(?) OR lower(display_name) LIKE lower(?) OR (discoverable = 1 AND lower(email) LIKE lower(?)))
    ORDER BY CASE WHEN lower(username) = lower(?) THEN 0 ELSE 1 END, username
    LIMIT 20`).all(like, like, like, q) as Record<string, unknown>[];
  return rows.filter((r) => String(r.id) !== requesterId).map(publicUser);
}

/* ------------------------------------------------------------------ projects */

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  format: string;
  status: string;
  favorite: boolean;
  archived: boolean;
  thumbnail: string | null;
  createdAt: string;
  updatedAt: string;
  ownerId: string;
  ownerName: string;
  role: Role;
  collaboratorCount: number;
}

function projectRowToSummary(db: Db, row: Record<string, unknown>, role: Role): ProjectSummary {
  const owner = db.prepare('SELECT display_name FROM users WHERE id = ?').get(String(row.owner_id)) as { display_name: string } | undefined;
  const count = db.prepare('SELECT COUNT(*) as c FROM project_members WHERE project_id = ?').get(String(row.id)) as { c: number };
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description),
    format: String(row.format),
    status: String(row.status),
    favorite: Boolean(row.favorite),
    archived: Boolean(row.archived),
    thumbnail: row.thumbnail ? String(row.thumbnail) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    ownerId: String(row.owner_id),
    ownerName: owner?.display_name ?? 'Unknown',
    role,
    collaboratorCount: Number(count.c),
  };
}

export function createProject(db: Db, input: {
  name: string;
  ownerId: string;
  doc: NovaDocument;
  description?: string;
  format?: string;
}): ProjectSummary {
  const projectId = id('prj');
  const timestamp = now();
  db.prepare(`INSERT INTO projects (id, name, description, owner_id, doc_json, clocks_json, lamport, rev, format, status, favorite, archived, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, '{}', 0, 0, ?, 'active', 0, 0, ?, ?)`).run(
    projectId,
    input.name,
    input.description ?? input.doc.meta?.description ?? '',
    input.ownerId,
    JSON.stringify(input.doc),
    input.format ?? input.doc.format,
    timestamp,
    timestamp,
  );
  db.prepare('INSERT INTO versions (id, project_id, label, doc_json, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    id('ver'), projectId, 'Initial version', JSON.stringify(input.doc), input.ownerId, timestamp,
  );
  return projectRowToSummary(db, db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as Record<string, unknown>, 'owner');
}

export function listProjects(db: Db, userId: string): ProjectSummary[] {
  const rows = db.prepare(`SELECT p.*, 'owner' as member_role FROM projects p WHERE p.owner_id = ?
    UNION
    SELECT p.*, m.role as member_role FROM projects p JOIN project_members m ON m.project_id = p.id WHERE m.user_id = ?
    ORDER BY p.updated_at DESC`).all(userId, userId) as Record<string, unknown>[];
  return rows.map((row) => projectRowToSummary(db, row, String(row.member_role) as Role));
}

export function getProjectRow(db: Db, projectId: string): Record<string, unknown> | undefined {
  return db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as Record<string, unknown> | undefined;
}

export function listMembers(db: Db, projectId: string): Array<PublicUser & { role: Role; addedAt: string }> {
  const rows = db.prepare(`SELECT u.*, m.role, m.added_at FROM project_members m JOIN users u ON u.id = m.user_id
    WHERE m.project_id = ? ORDER BY m.added_at`).all(projectId) as Record<string, unknown>[];
  return rows.map((row) => ({ ...publicUser(row), role: String(row.role) as Role, addedAt: String(row.added_at) }));
}

export function addMember(db: Db, projectId: string, userId: string, role: Role, addedBy: string): void {
  db.prepare(`INSERT INTO project_members (project_id, user_id, role, added_at, added_by) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(project_id, user_id) DO UPDATE SET role = excluded.role`).run(projectId, userId, role, now(), addedBy);
}

export function removeMember(db: Db, projectId: string, userId: string): void {
  db.prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = ?').run(projectId, userId);
}

export function updateProject(db: Db, projectId: string, patch: Record<string, unknown>): void {
  const allowed = ['name', 'description', 'status', 'favorite', 'archived', 'thumbnail', 'format', 'settings_json'];
  const fields: string[] = [];
  const values: unknown[] = [];
  for (const [key, value] of Object.entries(patch)) {
    if (!allowed.includes(key)) continue;
    fields.push(`${key} = ?`);
    values.push(value);
  }
  if (!fields.length) return;
  fields.push('updated_at = ?');
  values.push(now(), projectId);
  db.prepare(`UPDATE projects SET ${fields.join(', ')} WHERE id = ?`).run(...values as never[]);
}

export function deleteProject(db: Db, projectId: string): void {
  db.prepare('DELETE FROM projects WHERE id = ?').run(projectId);
}

export function saveDocument(db: Db, projectId: string, doc: NovaDocument, clocks: Record<string, unknown>, lamport: number, rev: number): void {
  db.prepare('UPDATE projects SET doc_json = ?, clocks_json = ?, lamport = ?, rev = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(doc), JSON.stringify(clocks), lamport, rev, now(), projectId,
  );
}

export function loadDocument(db: Db, projectId: string): { doc: NovaDocument; clocks: Record<string, unknown>; lamport: number; rev: number } | null {
  const row = getProjectRow(db, projectId);
  if (!row) return null;
  try {
    return {
      doc: JSON.parse(String(row.doc_json)) as NovaDocument,
      clocks: JSON.parse(String(row.clocks_json ?? '{}')) as Record<string, unknown>,
      lamport: Number(row.lamport ?? 0),
      rev: Number(row.rev ?? 0),
    };
  } catch {
    return null;
  }
}

/* --------------------------------------------------------------- invitations */

export interface InvitationView {
  id: string;
  projectId: string;
  projectName: string;
  role: Role;
  status: string;
  message: string;
  createdAt: string;
  inviter: PublicUser | null;
  invitee: PublicUser | null;
}

export function createInvitation(db: Db, input: {
  projectId: string;
  inviterId: string;
  inviteeId: string;
  role: Role;
  message?: string;
}): InvitationView {
  const existing = db.prepare(`SELECT * FROM invitations WHERE project_id = ? AND invitee_id = ? AND status = 'pending'`).get(input.projectId, input.inviteeId);
  if (existing) throw new Error('An invitation is already pending for this user.');
  const invitationId = id('inv');
  db.prepare(`INSERT INTO invitations (id, project_id, inviter_id, invitee_id, role, status, message, created_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`).run(
    invitationId, input.projectId, input.inviterId, input.inviteeId, input.role, input.message ?? '', now(),
  );
  return getInvitation(db, invitationId)!;
}

export function getInvitation(db: Db, invitationId: string): InvitationView | null {
  const row = db.prepare('SELECT * FROM invitations WHERE id = ?').get(invitationId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const project = getProjectRow(db, String(row.project_id));
  const inviter = db.prepare('SELECT * FROM users WHERE id = ?').get(String(row.inviter_id)) as Record<string, unknown> | undefined;
  const invitee = db.prepare('SELECT * FROM users WHERE id = ?').get(String(row.invitee_id)) as Record<string, unknown> | undefined;
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    projectName: project ? String(project.name) : 'Unknown project',
    role: String(row.role) as Role,
    status: String(row.status),
    message: String(row.message ?? ''),
    createdAt: String(row.created_at),
    inviter: inviter ? publicUser(inviter) : null,
    invitee: invitee ? publicUser(invitee) : null,
  };
}

export function listInvitations(db: Db, userId: string): InvitationView[] {
  const rows = db.prepare(`SELECT id FROM invitations WHERE invitee_id = ? AND status = 'pending' ORDER BY created_at DESC`).all(userId) as Array<{ id: string }>;
  return rows.map((r) => getInvitation(db, r.id)).filter((x): x is InvitationView => Boolean(x));
}

export function listSentInvitations(db: Db, projectId: string): InvitationView[] {
  const rows = db.prepare(`SELECT id FROM invitations WHERE project_id = ? AND status = 'pending' ORDER BY created_at DESC`).all(projectId) as Array<{ id: string }>;
  return rows.map((r) => getInvitation(db, r.id)).filter((x): x is InvitationView => Boolean(x));
}

export function respondInvitation(db: Db, invitationId: string, userId: string, accept: boolean): InvitationView | null {
  const row = db.prepare('SELECT * FROM invitations WHERE id = ?').get(invitationId) as Record<string, unknown> | undefined;
  if (!row || String(row.invitee_id) !== userId || String(row.status) !== 'pending') return null;
  db.prepare('UPDATE invitations SET status = ?, responded_at = ? WHERE id = ?').run(accept ? 'accepted' : 'declined', now(), invitationId);
  if (accept) addMember(db, String(row.project_id), userId, String(row.role) as Role, String(row.inviter_id));
  return getInvitation(db, invitationId);
}

export function cancelInvitation(db: Db, invitationId: string, actorId: string): boolean {
  const row = db.prepare('SELECT * FROM invitations WHERE id = ?').get(invitationId) as Record<string, unknown> | undefined;
  if (!row || String(row.inviter_id) !== actorId) return false;
  db.prepare(`UPDATE invitations SET status = 'cancelled', responded_at = ? WHERE id = ?`).run(now(), invitationId);
  return true;
}

/* --------------------------------------------------------------- share links */

export function createInviteLink(db: Db, projectId: string, role: Role, createdBy: string): { id: string; token: string; role: Role } {
  const token = id('lnk').replace(/[^a-z0-9]/gi, '').slice(0, 24);
  const linkId = id('link');
  db.prepare('INSERT INTO invite_links (id, project_id, token, role, enabled, created_at, created_by) VALUES (?, ?, ?, ?, 1, ?, ?)').run(
    linkId, projectId, token, role, now(), createdBy,
  );
  return { id: linkId, token, role };
}

export function listInviteLinks(db: Db, projectId: string): Array<{ id: string; token: string; role: Role; enabled: boolean; createdAt: string }> {
  const rows = db.prepare('SELECT * FROM invite_links WHERE project_id = ? ORDER BY created_at DESC').all(projectId) as Record<string, unknown>[];
  return rows.map((r) => ({ id: String(r.id), token: String(r.token), role: String(r.role) as Role, enabled: Boolean(r.enabled), createdAt: String(r.created_at) }));
}

export function revokeInviteLink(db: Db, linkId: string, projectId: string): boolean {
  const result = db.prepare('UPDATE invite_links SET enabled = 0 WHERE id = ? AND project_id = ?').run(linkId, projectId);
  return Number(result.changes) > 0;
}

export function joinByLink(db: Db, token: string, userId: string): { projectId: string; role: Role } | null {
  const row = db.prepare('SELECT * FROM invite_links WHERE token = ? AND enabled = 1').get(token) as Record<string, unknown> | undefined;
  if (!row) return null;
  const projectId = String(row.project_id);
  const role = String(row.role) as Role;
  addMember(db, projectId, userId, role, String(row.created_by));
  return { projectId, role };
}

/* ------------------------------------------------------------------ comments */

export interface CommentView {
  id: string;
  projectId: string;
  screenId: string | null;
  nodeId: string | null;
  body: string;
  parentId: string | null;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
  author: PublicUser | null;
}

function commentRow(db: Db, row: Record<string, unknown>): CommentView {
  const author = db.prepare('SELECT * FROM users WHERE id = ?').get(String(row.author_id)) as Record<string, unknown> | undefined;
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    screenId: row.screen_id ? String(row.screen_id) : null,
    nodeId: row.node_id ? String(row.node_id) : null,
    body: String(row.body),
    parentId: row.parent_id ? String(row.parent_id) : null,
    resolved: Boolean(row.resolved),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    author: author ? publicUser(author) : null,
  };
}

export function createComment(db: Db, input: {
  projectId: string;
  authorId: string;
  body: string;
  screenId?: string | null;
  nodeId?: string | null;
  parentId?: string | null;
}): CommentView {
  const commentId = id('cmt');
  db.prepare(`INSERT INTO comments (id, project_id, screen_id, node_id, author_id, body, parent_id, resolved, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`).run(
    commentId, input.projectId, input.screenId ?? null, input.nodeId ?? null, input.authorId,
    input.body.slice(0, 4000), input.parentId ?? null, now(), now(),
  );
  return commentRow(db, db.prepare('SELECT * FROM comments WHERE id = ?').get(commentId) as Record<string, unknown>);
}

export function listComments(db: Db, projectId: string): CommentView[] {
  const rows = db.prepare('SELECT * FROM comments WHERE project_id = ? ORDER BY created_at').all(projectId) as Record<string, unknown>[];
  return rows.map((r) => commentRow(db, r));
}

export function updateComment(db: Db, commentId: string, patch: { body?: string; resolved?: boolean }): CommentView | null {
  const row = db.prepare('SELECT * FROM comments WHERE id = ?').get(commentId) as Record<string, unknown> | undefined;
  if (!row) return null;
  if (patch.body !== undefined) db.prepare('UPDATE comments SET body = ?, updated_at = ? WHERE id = ?').run(patch.body.slice(0, 4000), now(), commentId);
  if (patch.resolved !== undefined) db.prepare('UPDATE comments SET resolved = ?, updated_at = ? WHERE id = ?').run(patch.resolved ? 1 : 0, now(), commentId);
  return commentRow(db, db.prepare('SELECT * FROM comments WHERE id = ?').get(commentId) as Record<string, unknown>);
}

export function deleteComment(db: Db, commentId: string): boolean {
  const result = db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
  return Number(result.changes) > 0;
}

/* ------------------------------------------------------------- notifications */

export interface NotificationView {
  id: string;
  type: string;
  title: string;
  body: string;
  projectId: string | null;
  actorId: string | null;
  data: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

export function pushNotification(db: Db, input: {
  userId: string;
  type: string;
  title: string;
  body?: string;
  projectId?: string | null;
  actorId?: string | null;
  data?: Record<string, unknown>;
}): NotificationView {
  const notificationId = id('ntf');
  db.prepare(`INSERT INTO notifications (id, user_id, type, title, body, project_id, actor_id, data_json, read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`).run(
    notificationId, input.userId, input.type, input.title, input.body ?? '', input.projectId ?? null,
    input.actorId ?? null, JSON.stringify(input.data ?? {}), now(),
  );
  return getNotification(db, notificationId)!;
}

export function getNotification(db: Db, notificationId: string): NotificationView | null {
  const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(notificationId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    type: String(row.type),
    title: String(row.title),
    body: String(row.body),
    projectId: row.project_id ? String(row.project_id) : null,
    actorId: row.actor_id ? String(row.actor_id) : null,
    data: JSON.parse(String(row.data_json ?? '{}')),
    read: Boolean(row.read),
    createdAt: String(row.created_at),
  };
}

export function listNotifications(db: Db, userId: string): NotificationView[] {
  const rows = db.prepare('SELECT id FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').all(userId) as Array<{ id: string }>;
  return rows.map((r) => getNotification(db, r.id)).filter((x): x is NotificationView => Boolean(x));
}

export function markNotificationsRead(db: Db, userId: string, ids?: string[]): void {
  if (ids?.length) {
    for (const notificationId of ids) db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?').run(notificationId, userId);
  } else {
    db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(userId);
  }
}

/* ------------------------------------------------------------------ versions */

export interface VersionView {
  id: string;
  label: string;
  createdAt: string;
  createdBy: string | null;
}

export function createVersion(db: Db, projectId: string, label: string, doc: NovaDocument, userId: string | null): VersionView {
  const versionId = id('ver');
  db.prepare('INSERT INTO versions (id, project_id, label, doc_json, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    versionId, projectId, label, JSON.stringify(doc), userId, now(),
  );
  const count = db.prepare('SELECT COUNT(*) as c FROM versions WHERE project_id = ?').get(projectId) as { c: number };
  if (Number(count.c) > 50) {
    const oldest = db.prepare('SELECT id FROM versions WHERE project_id = ? ORDER BY created_at LIMIT ?').all(projectId, Number(count.c) - 50) as Array<{ id: string }>;
    for (const row of oldest) db.prepare('DELETE FROM versions WHERE id = ?').run(row.id);
  }
  return { id: versionId, label, createdAt: now(), createdBy: userId };
}

export function listVersions(db: Db, projectId: string): VersionView[] {
  const rows = db.prepare('SELECT id, label, created_at, created_by FROM versions WHERE project_id = ? ORDER BY created_at DESC LIMIT 50').all(projectId) as Record<string, unknown>[];
  return rows.map((r) => ({ id: String(r.id), label: String(r.label), createdAt: String(r.created_at), createdBy: r.created_by ? String(r.created_by) : null }));
}

export function getVersionDoc(db: Db, projectId: string, versionId: string): NovaDocument | null {
  const row = db.prepare('SELECT doc_json FROM versions WHERE id = ? AND project_id = ?').get(versionId, projectId) as { doc_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.doc_json) as NovaDocument;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------- assets */

export interface AssetView {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
}

export function addAsset(db: Db, projectId: string, name: string, mime: string, data: Uint8Array): AssetView {
  const assetId = id('ast');
  db.prepare('INSERT INTO assets (id, project_id, name, mime, size, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    assetId, projectId, name, mime, data.length, data, now(),
  );
  return { id: assetId, name, mime, size: data.length, createdAt: now() };
}

export function listAssets(db: Db, projectId: string): AssetView[] {
  const rows = db.prepare('SELECT id, name, mime, size, created_at FROM assets WHERE project_id = ? ORDER BY created_at').all(projectId) as Record<string, unknown>[];
  return rows.map((r) => ({ id: String(r.id), name: String(r.name), mime: String(r.mime), size: Number(r.size), createdAt: String(r.created_at) }));
}

export function getAsset(db: Db, projectId: string, assetId: string): { name: string; mime: string; data: Uint8Array } | null {
  const row = db.prepare('SELECT name, mime, data FROM assets WHERE id = ? AND project_id = ?').get(assetId, projectId) as
    | { name: string; mime: string; data: Uint8Array }
    | undefined;
  return row ?? null;
}

export function deleteAsset(db: Db, projectId: string, assetId: string): boolean {
  const result = db.prepare('DELETE FROM assets WHERE id = ? AND project_id = ?').run(assetId, projectId);
  return Number(result.changes) > 0;
}

export function userExists(db: Db, userId: string): boolean {
  return Boolean(db.prepare('SELECT id FROM users WHERE id = ?').get(userId));
}

export function authUserById(db: Db, userId: string): AuthUser | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
  return row ? userFromRow(row) : null;
}
