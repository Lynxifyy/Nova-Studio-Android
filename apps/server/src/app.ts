import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer, type Server } from 'node:http';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Db } from './db.js';
import { id, now } from './db.js';
import {
  authMiddleware, createToken, requireAuth, userFromRow, verifyPassword, verifyToken,
} from './auth.js';
import { can, getRole, guard, projectRoleOf, roleRank, type Role } from './permissions.js';
import { CollabHub } from './hub.js';
import {
  addAsset, addMember, authUserById, cancelInvitation, createComment, createInvitation, createInviteLink,
  createProject, createUser, createVersion, deleteAsset, deleteComment, deleteProject, findUserByEmail,
  findUserByUsername, findByProvider, getAsset, getInvitation, getProjectRow, getVersionDoc, joinByLink,
  listAssets, listComments, listInvitations, listInviteLinks, listMembers, listNotifications, listProjects,
  listSentInvitations, listVersions, loadDocument, markNotificationsRead, publicUser, pushNotification,
  removeMember, respondInvitation, revokeInviteLink, saveDocument, searchUsers, updateComment, updateProject,
  type InvitationView,
} from './repositories.js';
import { defaultPreviewTargets, getJob, listJobs, startExport, type ExportOptions } from './exportService.js';
import { createEmptyDocument, createStarterDocument, importProject, normalizeDocument, type FormatId, type NovaDocument } from '@nova/core';

export interface AppOptions {
  db: Db;
  secret: string;
  exportDir: string;
  webOrigin?: string;
  corsOrigin?: string;
  webDist?: string;
  previewsEnabled?: boolean;
  rateLimit?: boolean;
}

export interface AppBundle {
  app: express.Express;
  server: Server;
  hub: CollabHub;
  close: () => Promise<void>;
}

const ROLES: Role[] = ['owner', 'admin', 'editor', 'commenter', 'viewer'];

/* ------------------------------------------------------------------ helpers */

function fail(res: Response, status: number, message: string, extra: Record<string, unknown> = {}): void {
  res.status(status).json({ error: message, ...extra });
}

function parseBody<T>(schema: z.ZodType<T>, req: Request, res: Response): T | null {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, 'Invalid request body', {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return null;
  }
  return parsed.data;
}

function tokenFor(userId: string, secret: string) {
  return createToken(userId, secret);
}

function summaryFor(db: Db, projectId: string, userId: string) {
  const row = getProjectRow(db, projectId);
  if (!row) return null;
  const role = getRole(db, projectId, userId);
  if (!role) return null;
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
    role,
  };
}

function notify(db: Db, hub: CollabHub, input: Parameters<typeof pushNotification>[1]): void {
  const notification = pushNotification(db, input);
  hub.sendToUser(input.userId, { type: 'notification', notification });
}

function rateLimiter(limit: number, windowMs: number) {
  const buckets = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip ?? 'unknown'}:${req.path}`;
    const nowMs = Date.now();
    if (buckets.size > 10_000) {
      for (const [entryKey, entry] of buckets) if (entry.reset < nowMs) buckets.delete(entryKey);
    }
    const bucket = buckets.get(key);
    if (!bucket || bucket.reset < nowMs) {
      buckets.set(key, { count: 1, reset: nowMs + windowMs });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      fail(res, 429, 'Too many requests. Please slow down.');
      return;
    }
    next();
  };
}

function providerConfig(provider: string): { configured: boolean; clientId?: string; clientSecret?: string; authorizeUrl?: string; tokenUrl?: string; profileUrl?: string; scope?: string; reason?: string } {
  if (provider === 'google') {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    return {
      configured: Boolean(clientId && clientSecret),
      clientId,
      clientSecret,
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      profileUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
      scope: 'openid email profile',
      reason: 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google sign-in.',
    };
  }
  if (provider === 'discord') {
    const clientId = process.env.DISCORD_CLIENT_ID;
    const clientSecret = process.env.DISCORD_CLIENT_SECRET;
    return {
      configured: Boolean(clientId && clientSecret),
      clientId,
      clientSecret,
      authorizeUrl: 'https://discord.com/oauth2/authorize',
      tokenUrl: 'https://discord.com/api/oauth2/token',
      profileUrl: 'https://discord.com/api/users/@me',
      scope: 'identify email',
      reason: 'Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET to enable Discord sign-in.',
    };
  }
  if (provider === 'proton') {
    return {
      configured: false,
      reason: 'Proton does not publish a public OAuth 2.0 / OpenID Connect provider for third-party apps. Nova Studio therefore does not fake Proton sign-in; use email/password or another configured provider.',
    };
  }
  return { configured: false, reason: 'Unknown provider.' };
}

function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  return Object.fromEntries(header.split(';').map((part) => {
    const index = part.indexOf('=');
    if (index < 0) return [part.trim(), ''];
    return [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1).trim())];
  }).filter(([key]) => key));
}

/* --------------------------------------------------------------------- app */

export function createApp(options: AppOptions): AppBundle {
  const { db, secret } = options;
  const app = express();
  const server = createServer(app);
  const hub = new CollabHub(db, secret);

  app.disable('x-powered-by');
  if (process.env.NOVA_TRUST_PROXY) app.set('trust proxy', Number(process.env.NOVA_TRUST_PROXY) || 1);
  app.use(express.json({ limit: '8mb' }));
  app.use((req, res, next) => {
    const origin = options.corsOrigin ?? '*';
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(authMiddleware(db, secret));

  /* ------------------------------------------------------------------- auth */

  const shareLimiter = options.rateLimit === false ? (_req: Request, _res: Response, next: NextFunction) => next() : rateLimiter(60, 60_000);
  const authLimiter = options.rateLimit === false
    ? (_req: Request, _res: Response, next: NextFunction) => next()
    : rateLimiter(10, 60_000);
  const registerLimiter = options.rateLimit === false
    ? (_req: Request, _res: Response, next: NextFunction) => next()
    : rateLimiter(5, 60_000);

  app.post('/api/auth/register', registerLimiter, (req, res) => {
    const body = parseBody(z.object({
      email: z.string().email(),
      username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/),
      displayName: z.string().min(1).max(64),
      password: z.string().min(8).max(200),
    }), req, res);
    if (!body) return;
    if (findUserByEmail(db, body.email)) return fail(res, 409, 'An account with this email already exists.');
    if (findUserByUsername(db, body.username)) return fail(res, 409, 'This username is already taken.');
    const user = createUser(db, body);
    res.status(201).json({ token: tokenFor(user.id, secret), user: publicUser({ ...user, display_name: user.displayName, avatar_color: user.avatarColor, bio: '' }) });
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const body = parseBody(z.object({ email: z.string().min(3), password: z.string().min(1) }), req, res);
    if (!body) return;
    const row = findUserByEmail(db, body.email) ?? findUserByUsername(db, body.email);
    if (!row || !verifyPassword(body.password, row.password_hash ? String(row.password_hash) : null)) {
      return fail(res, 401, 'Incorrect email or password.');
    }
    const user = userFromRow(row);
    res.json({ token: tokenFor(user.id, secret), user: { ...publicUser(row), email: user.email } });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
    res.json({ user: { ...publicUser(row), email: req.user!.email, discoverable: Boolean(row.discoverable) } });
  });

  app.patch('/api/auth/profile', requireAuth, (req, res) => {
    const body = parseBody(z.object({
      displayName: z.string().min(1).max(64).optional(),
      bio: z.string().max(280).optional(),
      discoverable: z.boolean().optional(),
    }), req, res);
    if (!body) return;
    if (body.displayName !== undefined) db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(body.displayName, req.user!.id);
    if (body.bio !== undefined) db.prepare('UPDATE users SET bio = ? WHERE id = ?').run(body.bio, req.user!.id);
    if (body.discoverable !== undefined) db.prepare('UPDATE users SET discoverable = ? WHERE id = ?').run(body.discoverable ? 1 : 0, req.user!.id);
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
    res.json({ user: { ...publicUser(row), email: req.user!.email, discoverable: Boolean(row.discoverable) } });
  });

  app.get('/api/auth/providers', (_req, res) => {
    const providers = ['google', 'discord', 'proton'].map((provider) => {
      const config = providerConfig(provider);
      return { provider, configured: config.configured, reason: config.configured ? null : config.reason };
    });
    res.json({ providers });
  });

  app.get('/api/auth/oauth/:provider/start', (req, res) => {
    const provider = String(req.params.provider);
    const config = providerConfig(provider);
    if (!config.configured) return fail(res, 501, config.reason ?? 'Provider not configured.');
    const state = id('st');
    db.prepare('DELETE FROM oauth_states WHERE created_at <= ?').run(new Date(Date.now() - 10 * 60_000).toISOString());
    db.prepare('INSERT INTO oauth_states (state, provider, redirect, created_at) VALUES (?, ?, ?, ?)').run(state, provider, String(req.query.redirect ?? ''), now());
    res.cookie('nova_oauth_state', state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure,
      maxAge: 10 * 60_000,
      path: '/api/auth/oauth',
    });
    const redirectUri = `${req.protocol}://${req.get('host')}/api/auth/oauth/${provider}/callback`;
    const url = new URL(config.authorizeUrl!);
    url.searchParams.set('client_id', config.clientId!);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', config.scope!);
    url.searchParams.set('state', state);
    url.searchParams.set('prompt', 'select_account');
    res.json({ url: url.toString() });
  });

  app.get('/api/auth/oauth/:provider/callback', async (req, res) => {
    const provider = String(req.params.provider);
    const config = providerConfig(provider);
    if (!config.configured) return fail(res, 501, 'Provider not configured.');
    const code = String(req.query.code ?? '');
    const state = String(req.query.state ?? '');
    const cookieState = parseCookies(req.headers.cookie).nova_oauth_state ?? '';
    res.clearCookie('nova_oauth_state', { path: '/api/auth/oauth' });
    const stored = db.prepare('SELECT * FROM oauth_states WHERE state = ? AND created_at > ?')
      .get(state, new Date(Date.now() - 10 * 60_000).toISOString()) as { provider: string } | undefined;
    db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
    if (!stored || stored.provider !== provider || !code || !cookieState || cookieState !== state) {
      return fail(res, 400, 'Invalid or expired OAuth state.');
    }
    const redirectUri = `${req.protocol}://${req.get('host')}/api/auth/oauth/${provider}/callback`;
    try {
      const tokenResponse = await fetch(config.tokenUrl!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({
          client_id: config.clientId!,
          client_secret: config.clientSecret!,
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        }),
      });
      if (!tokenResponse.ok) throw new Error(`Token exchange failed (${tokenResponse.status})`);
      const tokens = await tokenResponse.json() as { access_token?: string };
      if (!tokens.access_token) throw new Error('No access token returned');
      const profileResponse = await fetch(config.profileUrl!, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
      if (!profileResponse.ok) throw new Error(`Profile request failed (${profileResponse.status})`);
      const profile = await profileResponse.json() as Record<string, unknown>;
      const email = profile.email ? String(profile.email) : null;
      const emailVerified = profile.email_verified === true || profile.verified === true;
      const providerId = String(profile.id ?? profile.sub ?? '');
      const displayName = String(profile.name ?? profile.username ?? profile.global_name ?? email?.split('@')[0] ?? 'Nova user');
      let row = findByProvider(db, provider, providerId);
      if (!row && email) {
        const existing = findUserByEmail(db, email);
        if (existing && !emailVerified) {
          throw new Error('The provider email is not verified. Sign in with the existing account method first.');
        }
        row = existing;
      }
      if (!row) {
        let username = String(profile.preferred_username ?? profile.username ?? displayName).toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 24) || 'nova';
        let suffix = 1;
        while (findUserByUsername(db, username)) {
          suffix += 1;
          username = `${username.slice(0, 20)}${suffix}`;
        }
        const user = createUser(db, { email: emailVerified ? email : null, username, displayName, provider, providerId });
        row = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown>;
      } else {
        db.prepare('UPDATE users SET provider = ?, provider_id = ? WHERE id = ?').run(provider, providerId, String(row.id));
      }
      const user = userFromRow(row);
      const target = new URL(`${options.webOrigin ?? ''}/auth/callback`);
      target.hash = `token=${encodeURIComponent(tokenFor(user.id, secret))}`;
      res.redirect(target.toString());
    } catch (error) {
      fail(res, 502, `OAuth sign-in failed: ${(error as Error).message}`);
    }
  });

  /* ------------------------------------------------------------------ users */

  app.get('/api/users/search', requireAuth, (req, res) => {
    const query = String(req.query.q ?? '');
    if (query.trim().length < 2) return res.json({ users: [] });
    res.json({ users: searchUsers(db, query, req.user!.id) });
  });

  app.get('/api/users/:username', requireAuth, (req, res) => {
    const row = findUserByUsername(db, String(req.params.username));
    if (!row) return fail(res, 404, 'User not found.');
    res.json({ user: publicUser(row) });
  });

  /* --------------------------------------------------------------- projects */

  app.get('/api/projects', requireAuth, (req, res) => {
    const projects = listProjects(db, req.user!.id);
    const online = new Set(hub.onlineUserIds());
    res.json({
      projects: projects.map((p) => ({
        ...p,
        online: p.id ? hub.presence(p.id).length : 0,
        hasCollaboratorsOnline: hub.presence(p.id).length > 0,
        meOnline: online.has(req.user!.id),
      })),
    });
  });

  app.post('/api/projects', requireAuth, (req, res) => {
    const body = parseBody(z.object({
      name: z.string().min(1).max(80),
      description: z.string().max(400).optional(),
      template: z.enum(['blank', 'starter']).optional(),
      format: z.string().optional(),
    }), req, res);
    if (!body) return;
    const doc: NovaDocument = body.template === 'starter'
      ? createStarterDocument(body.name, (body.format ?? 'compose') as FormatId)
      : createEmptyDocument(body.name, (body.format ?? 'json') as FormatId);
    if (body.description) doc.meta.description = body.description;
    const project = createProject(db, { name: body.name, ownerId: req.user!.id, doc, description: body.description, format: doc.format });
    res.status(201).json({ project });
  });

  app.post('/api/projects/import', requireAuth, (req, res) => {
    const body = parseBody(z.object({
      name: z.string().min(1).max(80).optional(),
      files: z.array(z.object({
        path: z.string().min(1).max(300),
        content: z.string().min(1).max(8_000_000),
      })).min(1).max(50),
    }), req, res);
    if (!body) return;
    try {
      const result = importProject(body.files.map((file) => ({ ...file, encoding: 'utf8' as const })));
      const doc = result.doc;
      const name = body.name?.trim() || doc.name || 'Imported project';
      doc.name = name;
      const project = createProject(db, {
        name, ownerId: req.user!.id, doc, description: doc.meta.description, format: doc.format,
      });
      res.status(201).json({ project, warnings: result.warnings, approximate: result.approximate });
    } catch (error) {
      fail(res, 400, (error as Error).message || 'Import failed.');
    }
  });

  app.get('/api/projects/:projectId', requireAuth, guard(db, 'view'), (req, res) => {
    const projectId = String(req.params.projectId);
    const summary = summaryFor(db, projectId, req.user!.id);
    const loaded = loadDocument(db, projectId);
    if (!summary || !loaded) return fail(res, 404, 'Project not found.');
    const role = projectRoleOf(req);
    const live = hub.getDoc(projectId);
    const snapshot = hub.snapshot(projectId);
    res.json({
      project: { ...summary, doc: live ?? normalizeDocument(loaded.doc), rev: snapshot?.rev ?? loaded.rev },
      members: listMembers(db, projectId),
      invitations: can(role, 'invite') ? listSentInvitations(db, projectId) : [],
      shareLinks: can(role, 'manage') ? listInviteLinks(db, projectId) : [],
      presence: hub.presence(projectId),
      capabilities: {
        edit: can(role, 'edit'),
        comment: can(role, 'comment'),
        invite: can(role, 'invite'),
        manage: can(role, 'manage'),
        export: can(role, 'export'),
        delete: can(role, 'delete'),
      },
      versions: listVersions(db, projectId),
    });
  });

  app.patch('/api/projects/:projectId', requireAuth, guard(db, 'manage'), (req, res) => {
    const body = parseBody(z.object({
      name: z.string().min(1).max(80).optional(),
      description: z.string().max(400).optional(),
      status: z.enum(['active', 'paused', 'shipped']).optional(),
      favorite: z.boolean().optional(),
      archived: z.boolean().optional(),
      thumbnail: z.string().max(400_000).nullable().optional(),
      exportRole: z.enum(['viewer', 'commenter', 'editor', 'admin']).optional(),
    }), req, res);
    if (!body) return;
    const projectId = String(req.params.projectId);
    const patch: Record<string, unknown> = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.description !== undefined) patch.description = body.description;
    if (body.status !== undefined) patch.status = body.status;
    if (body.favorite !== undefined) patch.favorite = body.favorite ? 1 : 0;
    if (body.archived !== undefined) patch.archived = body.archived ? 1 : 0;
    if (body.thumbnail !== undefined) patch.thumbnail = body.thumbnail;
    if (body.exportRole !== undefined) {
      const row = getProjectRow(db, projectId)!;
      const settings = JSON.parse(String(row.settings_json ?? '{}'));
      settings.exportRole = body.exportRole;
      patch.settings_json = JSON.stringify(settings);
    }
    updateProject(db, projectId, patch);
    res.json({ project: summaryFor(db, projectId, req.user!.id) });
  });

  app.delete('/api/projects/:projectId', requireAuth, guard(db, 'delete'), (req, res) => {
    deleteProject(db, String(req.params.projectId));
    res.json({ ok: true });
  });

  app.post('/api/projects/:projectId/duplicate', requireAuth, guard(db, 'view'), (req, res) => {
    const projectId = String(req.params.projectId);
    const row = getProjectRow(db, projectId)!;
    const loaded = loadDocument(db, projectId)!;
    const doc = normalizeDocument(loaded.doc);
    doc.name = `${doc.name} copy`;
    const copy = createProject(db, {
      name: `${String(row.name)} copy`,
      ownerId: req.user!.id,
      doc,
      description: String(row.description),
      format: String(row.format),
    });
    res.status(201).json({ project: copy });
  });

  app.post('/api/projects/:projectId/sync', requireAuth, guard(db, 'edit'), (req, res) => {
    const body = parseBody(z.object({
      ops: z.array(z.unknown()).max(500),
      baseRev: z.number().optional(),
    }), req, res);
    if (!body) return;
    const projectId = String(req.params.projectId);
    const rev = hub.applyExternalOps(projectId, body.ops as never[]);
    const loaded = loadDocument(db, projectId) ?? hub.snapshot(projectId);
    res.json({ rev, ...(loaded && 'doc' in loaded ? { doc: loaded.doc, clocks: loaded.clocks, lamport: loaded.lamport } : {}) });
  });

  /* -------------------------------------------------------- members & invites */

  app.get('/api/projects/:projectId/members', requireAuth, guard(db, 'view'), (req, res) => {
    const projectId = String(req.params.projectId);
    res.json({ members: listMembers(db, projectId), presence: hub.presence(projectId) });
  });

  app.patch('/api/projects/:projectId/members/:userId', requireAuth, guard(db, 'manage'), (req, res) => {
    const body = parseBody(z.object({ role: z.enum(['admin', 'editor', 'commenter', 'viewer']) }), req, res);
    if (!body) return;
    const projectId = String(req.params.projectId);
    const targetUserId = String(req.params.userId);
    const actorRole = projectRoleOf(req);
    const row = getProjectRow(db, projectId)!;
    if (String(row.owner_id) === targetUserId) return fail(res, 400, 'Ownership cannot be changed through member roles.');
    if (roleRank(actorRole) <= roleRank(body.role) && actorRole !== 'owner') {
      return fail(res, 403, 'You cannot grant a role equal to or above your own.');
    }
    addMember(db, projectId, targetUserId, body.role, req.user!.id);
    notify(db, hub, {
      userId: targetUserId,
      type: 'role_changed',
      title: `Your role in ${String(row.name)} is now ${body.role}`,
      projectId,
      actorId: req.user!.id,
    });
    res.json({ members: listMembers(db, projectId) });
  });

  app.delete('/api/projects/:projectId/members/:userId', requireAuth, guard(db, 'manage'), (req, res) => {
    const projectId = String(req.params.projectId);
    const targetUserId = String(req.params.userId);
    const row = getProjectRow(db, projectId)!;
    if (String(row.owner_id) === targetUserId) return fail(res, 400, 'The owner cannot be removed.');
    const actorRole = projectRoleOf(req);
    const targetRole = getRole(db, projectId, targetUserId);
    if (targetRole && roleRank(actorRole) <= roleRank(targetRole) && actorRole !== 'owner') {
      return fail(res, 403, 'You cannot remove a collaborator with an equal or higher role.');
    }
    removeMember(db, projectId, targetUserId);
    notify(db, hub, {
      userId: targetUserId,
      type: 'access_revoked',
      title: `Your access to ${String(row.name)} was removed`,
      projectId,
      actorId: req.user!.id,
    });
    res.json({ members: listMembers(db, projectId) });
  });

  app.post('/api/projects/:projectId/invitations', requireAuth, guard(db, 'invite'), (req, res) => {
    const body = parseBody(z.object({
      identifier: z.string().min(2),
      role: z.enum(['admin', 'editor', 'commenter', 'viewer']),
      message: z.string().max(300).optional(),
    }), req, res);
    if (!body) return;
    const projectId = String(req.params.projectId);
    const actorRole = projectRoleOf(req);
    if (roleRank(actorRole) <= roleRank(body.role) && actorRole !== 'owner') {
      return fail(res, 403, 'You cannot invite someone with a role equal to or above your own.');
    }
    const invitee = findUserByUsername(db, body.identifier) ?? findUserByEmail(db, body.identifier);
    if (!invitee) return fail(res, 404, 'No NOVA Studio user matches that username or email.');
    const inviteeId = String(invitee.id);
    if (inviteeId === req.user!.id) return fail(res, 400, 'You cannot invite yourself.');
    if (getRole(db, projectId, inviteeId)) return fail(res, 409, 'This user is already a collaborator.');
    const row = getProjectRow(db, projectId)!;
    let invitation: InvitationView;
    try {
      invitation = createInvitation(db, { projectId, inviterId: req.user!.id, inviteeId, role: body.role, message: body.message });
    } catch (error) {
      return fail(res, 409, (error as Error).message);
    }
    notify(db, hub, {
      userId: inviteeId,
      type: 'invitation',
      title: `${req.user!.displayName} invited you to ${String(row.name)}`,
      body: body.message ?? '',
      projectId,
      actorId: req.user!.id,
      data: { invitationId: invitation.id, role: body.role },
    });
    res.status(201).json({ invitation });
  });

  app.get('/api/projects/:projectId/invitations', requireAuth, guard(db, 'invite'), (req, res) => {
    res.json({ invitations: listSentInvitations(db, String(req.params.projectId)) });
  });

  app.delete('/api/projects/:projectId/invitations/:invitationId', requireAuth, guard(db, 'invite'), (req, res) => {
    const ok = cancelInvitation(db, String(req.params.invitationId), req.user!.id);
    if (!ok) return fail(res, 404, 'Invitation not found or not created by you.');
    res.json({ ok: true });
  });

  app.get('/api/invitations', requireAuth, (req, res) => {
    res.json({ invitations: listInvitations(db, req.user!.id) });
  });

  app.post('/api/invitations/:invitationId/accept', requireAuth, (req, res) => {
    const invitation = respondInvitation(db, String(req.params.invitationId), req.user!.id, true);
    if (!invitation) return fail(res, 404, 'Invitation not found.');
    const row = getProjectRow(db, invitation.projectId);
    if (row) {
      notify(db, hub, {
        userId: String(row.owner_id),
        type: 'invitation_accepted',
        title: `${req.user!.displayName} joined ${String(row.name)}`,
        projectId: invitation.projectId,
        actorId: req.user!.id,
      });
    }
    res.json({ invitation });
  });

  app.post('/api/invitations/:invitationId/decline', requireAuth, (req, res) => {
    const invitation = respondInvitation(db, String(req.params.invitationId), req.user!.id, false);
    if (!invitation) return fail(res, 404, 'Invitation not found.');
    res.json({ invitation });
  });

  app.post('/api/projects/:projectId/share-links', requireAuth, guard(db, 'manage'), (req, res) => {
    const body = parseBody(z.object({ role: z.enum(['editor', 'commenter', 'viewer']).default('viewer') }), req, res);
    if (!body) return;
    const link = createInviteLink(db, String(req.params.projectId), body.role, req.user!.id);
    res.status(201).json({ link });
  });

  app.get('/api/projects/:projectId/share-links', requireAuth, guard(db, 'manage'), (req, res) => {
    res.json({ links: listInviteLinks(db, String(req.params.projectId)) });
  });

  app.delete('/api/projects/:projectId/share-links/:linkId', requireAuth, guard(db, 'manage'), (req, res) => {
    const ok = revokeInviteLink(db, String(req.params.linkId), String(req.params.projectId));
    res.json({ ok });
  });

  app.post('/api/share/:token/join', requireAuth, shareLimiter, (req, res) => {
    const result = joinByLink(db, String(req.params.token), req.user!.id);
    if (!result) return fail(res, 404, 'This invite link is invalid or revoked.');
    res.json({ projectId: result.projectId, role: result.role });
  });

  /* --------------------------------------------------------------- comments */

  app.get('/api/projects/:projectId/comments', requireAuth, guard(db, 'view'), (req, res) => {
    res.json({ comments: listComments(db, String(req.params.projectId)) });
  });

  app.post('/api/projects/:projectId/comments', requireAuth, guard(db, 'comment'), (req, res) => {
    const body = parseBody(z.object({
      body: z.string().min(1).max(4000),
      screenId: z.string().optional().nullable(),
      nodeId: z.string().optional().nullable(),
      parentId: z.string().optional().nullable(),
    }), req, res);
    if (!body) return;
    const projectId = String(req.params.projectId);
    const comment = createComment(db, {
      projectId,
      authorId: req.user!.id,
      body: body.body,
      screenId: body.screenId,
      nodeId: body.nodeId,
      parentId: body.parentId,
    });
    hub.broadcast(projectId, { type: 'comment', comment });
    const row = getProjectRow(db, projectId)!;
    const recipients = new Map<string, string>();
    recipients.set(String(row.owner_id), 'owner');
    for (const member of listMembers(db, projectId)) recipients.set(member.id, member.role);
    for (const [recipientId] of recipients) {
      if (recipientId === req.user!.id) continue;
      notify(db, hub, {
        userId: recipientId,
        type: 'comment',
        title: `${req.user!.displayName} commented on ${String(row.name)}`,
        body: body.body.slice(0, 140),
        projectId,
        actorId: req.user!.id,
        data: { commentId: comment.id, nodeId: body.nodeId ?? null },
      });
    }
    const mentioned = new Set(Array.from(body.body.matchAll(/@([a-zA-Z0-9_.-]{3,32})/g), (match) => match[1].toLowerCase()));
    for (const username of mentioned) {
      const user = findUserByUsername(db, username);
      if (!user) continue;
      const mentionedId = String(user.id);
      if (mentionedId === req.user!.id || !recipients.has(mentionedId)) continue;
      notify(db, hub, {
        userId: mentionedId,
        type: 'mention',
        title: `${req.user!.displayName} mentioned you in ${String(row.name)}`,
        body: body.body.slice(0, 140),
        projectId,
        actorId: req.user!.id,
        data: { commentId: comment.id, nodeId: body.nodeId ?? null },
      });
    }
    res.status(201).json({ comment });
  });

  app.patch('/api/projects/:projectId/comments/:commentId', requireAuth, guard(db, 'comment'), (req, res) => {
    const body = parseBody(z.object({ body: z.string().min(1).max(4000).optional(), resolved: z.boolean().optional() }), req, res);
    if (!body) return;
    const projectId = String(req.params.projectId);
    const commentId = String(req.params.commentId);
    const row = db.prepare('SELECT * FROM comments WHERE id = ? AND project_id = ?').get(commentId, projectId) as Record<string, unknown> | undefined;
    if (!row) return fail(res, 404, 'Comment not found.');
    const actorRole = projectRoleOf(req);
    if (String(row.author_id) !== req.user!.id && !can(actorRole, 'manage')) return fail(res, 403, 'Only the author or a project admin can edit this comment.');
    const comment = updateComment(db, commentId, body);
    hub.broadcast(projectId, { type: 'comment:update', comment });
    res.json({ comment });
  });

  app.delete('/api/projects/:projectId/comments/:commentId', requireAuth, guard(db, 'comment'), (req, res) => {
    const projectId = String(req.params.projectId);
    const commentId = String(req.params.commentId);
    const row = db.prepare('SELECT * FROM comments WHERE id = ? AND project_id = ?').get(commentId, projectId) as Record<string, unknown> | undefined;
    if (!row) return fail(res, 404, 'Comment not found.');
    const actorRole = projectRoleOf(req);
    if (String(row.author_id) !== req.user!.id && !can(actorRole, 'manage')) return fail(res, 403, 'Only the author or a project admin can delete this comment.');
    deleteComment(db, commentId);
    hub.broadcast(projectId, { type: 'comment:delete', commentId });
    res.json({ ok: true });
  });

  /* ---------------------------------------------------------- notifications */

  app.get('/api/notifications', requireAuth, (req, res) => {
    res.json({ notifications: listNotifications(db, req.user!.id) });
  });

  app.post('/api/notifications/read', requireAuth, (req, res) => {
    const body = parseBody(z.object({ ids: z.array(z.string()).optional() }), req, res);
    if (!body) return;
    markNotificationsRead(db, req.user!.id, body.ids);
    res.json({ notifications: listNotifications(db, req.user!.id) });
  });

  /* --------------------------------------------------------------- versions */

  app.get('/api/projects/:projectId/versions', requireAuth, guard(db, 'view'), (req, res) => {
    res.json({ versions: listVersions(db, String(req.params.projectId)) });
  });

  app.post('/api/projects/:projectId/versions', requireAuth, guard(db, 'edit'), (req, res) => {
    const projectId = String(req.params.projectId);
    const body = parseBody(z.object({ label: z.string().min(1).max(120).optional() }), req, res);
    if (!body) return;
    const loaded = loadDocument(db, projectId)!;
    const version = createVersion(db, projectId, body.label ?? `Snapshot ${new Date().toLocaleString()}`, loaded.doc, req.user!.id);
    res.status(201).json({ version });
  });

  app.post('/api/projects/:projectId/versions/:versionId/restore', requireAuth, guard(db, 'edit'), (req, res) => {
    const projectId = String(req.params.projectId);
    const doc = getVersionDoc(db, projectId, String(req.params.versionId));
    if (!doc) return fail(res, 404, 'Version not found.');
    const loaded = loadDocument(db, projectId)!;
    const restored = normalizeDocument(doc);
    saveDocument(db, projectId, restored, {}, 0, loaded.rev + 1);
    hub.replaceDoc(projectId, restored, loaded.rev + 1);
    res.json({ ok: true, doc: restored });
  });

  /* ----------------------------------------------------------------- assets */

  app.get('/api/projects/:projectId/assets', requireAuth, guard(db, 'view'), (req, res) => {
    res.json({ assets: listAssets(db, String(req.params.projectId)) });
  });

  app.post('/api/projects/:projectId/assets', requireAuth, guard(db, 'edit'), (req, res) => {
    const body = parseBody(z.object({
      name: z.string().min(1).max(160),
      mime: z.string().min(1).max(120),
      dataBase64: z.string().min(1).max(12_000_000),
    }), req, res);
    if (!body) return;
    if (!/^(image\/(png|jpeg|webp|gif|svg\+xml)|font\/|application\/font-|application\/octet-stream)/.test(body.mime)) {
      return fail(res, 400, 'Unsupported asset type. Use an image or font file.');
    }
    const bytes = Buffer.from(body.dataBase64, 'base64');
    if (!bytes.length) return fail(res, 400, 'Empty asset.');
    if (bytes.length > 9_000_000) return fail(res, 413, 'Assets must be smaller than 9 MB.');
    const asset = addAsset(db, String(req.params.projectId), body.name, body.mime, new Uint8Array(bytes));
    res.status(201).json({ asset });
  });

  app.get('/api/projects/:projectId/assets/:assetId', (req, res, next) => {
    if (!req.user) {
      const token = String(req.query.token ?? '');
      const payload = token ? verifyToken(token, secret) : null;
      if (!payload) return fail(res, 401, 'Authentication required.');
      const role = getRole(db, String(req.params.projectId), payload.sub);
      if (!role) return fail(res, 403, 'Forbidden.');
      const asset = getAsset(db, String(req.params.projectId), String(req.params.assetId));
      if (!asset) return fail(res, 404, 'Asset not found.');
      res.setHeader('Content-Type', asset.mime);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
      res.send(Buffer.from(asset.data));
      return;
    }
    next();
  }, guard(db, 'view'), (req, res) => {
    const asset = getAsset(db, String(req.params.projectId), String(req.params.assetId));
    if (!asset) return fail(res, 404, 'Asset not found.');
    res.setHeader('Content-Type', asset.mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
    res.send(Buffer.from(asset.data));
  });

  app.delete('/api/projects/:projectId/assets/:assetId', requireAuth, guard(db, 'edit'), (req, res) => {
    res.json({ ok: deleteAsset(db, String(req.params.projectId), String(req.params.assetId)) });
  });

  /* ----------------------------------------------------------------- export */

  app.post('/api/projects/:projectId/exports', requireAuth, guard(db, 'export'), (req, res) => {
    const body = parseBody(z.object({
      format: z.enum(['json', 'html', 'css', 'javascript', 'compose', 'androidXml', 'androidNative', 'material3', 'imgui', 'svg']),
      screenIds: z.array(z.string()).optional(),
      includePreviews: z.boolean().default(true),
      includeAssets: z.boolean().default(true),
      includeDocumentation: z.boolean().default(true),
      exportName: z.string().max(80).optional(),
      packageName: z.string().max(120).optional(),
      previewTargets: z.array(z.object({
        id: z.string(),
        category: z.enum(['phone', 'tablet', 'custom', 'landscape']),
        label: z.string(),
        width: z.number().min(120).max(4000),
        height: z.number().min(120).max(4000),
        scale: z.number().min(0.5).max(4).default(2),
      })).max(12).optional(),
    }), req, res);
    if (!body) return;
    const projectId = String(req.params.projectId);
    const loaded = loadDocument(db, projectId);
    const row = getProjectRow(db, projectId);
    if (!loaded || !row) return fail(res, 404, 'Project not found.');
    const exportOptions: ExportOptions = {
      format: body.format,
      screenIds: body.screenIds,
      includePreviews: options.previewsEnabled === false ? false : body.includePreviews,
      includeAssets: body.includeAssets,
      includeDocumentation: body.includeDocumentation,
      exportName: body.exportName,
      packageName: body.packageName,
      previewTargets: body.previewTargets,
    };
    const job = startExport(db, {
      projectId,
      userId: req.user!.id,
      userName: req.user!.displayName,
      doc: normalizeDocument(loaded.doc),
      projectName: String(row.name),
      options: exportOptions,
      exportDir: options.exportDir,
    });
    res.status(202).json({ job });
  });

  app.get('/api/projects/:projectId/exports', requireAuth, guard(db, 'view'), (req, res) => {
    res.json({ jobs: listJobs(String(req.params.projectId)) });
  });

  app.get('/api/exports/:jobId', requireAuth, (req, res) => {
    const job = getJob(String(req.params.jobId));
    if (!job) return fail(res, 404, 'Export job not found.');
    if (job.userId !== req.user!.id && !getRole(db, job.projectId, req.user!.id)) return fail(res, 403, 'Forbidden.');
    res.json({ job });
  });

  app.get('/api/exports/:jobId/download', requireAuth, (req, res) => {
    const job = getJob(String(req.params.jobId));
    if (!job || !job.filePath || !existsSync(job.filePath)) return fail(res, 404, 'Export not ready.');
    if (job.userId !== req.user!.id && !getRole(db, job.projectId, req.user!.id)) return fail(res, 403, 'Forbidden.');
    res.download(job.filePath, job.fileName ?? 'nova-export.zip');
  });

  /* ------------------------------------------------------------------ misc */

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, version: '1.3.0', time: now() });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Static frontend (production build) when present.
  if (options.webDist && existsSync(join(options.webDist, 'index.html'))) {
    app.use(express.static(options.webDist));
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => {
      res.sendFile(join(options.webDist!, 'index.html'));
    });
  }

  // Central error handler: never leak stack traces.
  app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[server] unhandled error:', error.message);
    if (!res.headersSent) fail(res, 500, 'Internal server error');
  });

  hub.attach(server);

  return {
    app,
    server,
    hub,
    close: async () => {
      await hub.shutdown();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

