import type { Request, Response, NextFunction } from 'express';
import type { Db } from './db.js';

export type Role = 'owner' | 'admin' | 'editor' | 'commenter' | 'viewer';
export type Capability = 'view' | 'comment' | 'edit' | 'invite' | 'manage' | 'export' | 'delete' | 'transfer';

const RANK: Record<Role, number> = { viewer: 1, commenter: 2, editor: 3, admin: 4, owner: 5 };

const CAPABILITY_MIN_RANK: Record<Capability, number> = {
  view: 1,
  comment: 2,
  edit: 3,
  invite: 4,
  manage: 4,
  export: 3,
  delete: 5,
  transfer: 5,
};

export function roleRank(role: Role | null): number {
  return role ? RANK[role] : 0;
}

export function can(role: Role | null, capability: Capability): boolean {
  return roleRank(role) >= CAPABILITY_MIN_RANK[capability];
}

export function getRole(db: Db, projectId: string, userId: string): Role | null {
  const project = db.prepare('SELECT owner_id, settings_json FROM projects WHERE id = ?').get(projectId) as
    | { owner_id: string; settings_json: string }
    | undefined;
  if (!project) return null;
  if (project.owner_id === userId) return 'owner';
  const member = db.prepare('SELECT role FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, userId) as
    | { role: Role }
    | undefined;
  if (!member) return null;
  const settings = safeJson(project.settings_json) as { exportRole?: Role };
  return member.role;
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

export function projectSettings(db: Db, projectId: string): { exportRole?: Role } {
  const row = db.prepare('SELECT settings_json FROM projects WHERE id = ?').get(projectId) as { settings_json: string } | undefined;
  return (row ? safeJson(row.settings_json) : {}) as { exportRole?: Role };
}

export function requireCapability(db: Db, projectId: string, userId: string, capability: Capability): Role | null {
  const role = getRole(db, projectId, userId);
  if (!role) return null;
  if (capability === 'export') {
    const settings = projectSettings(db, projectId);
    if (settings.exportRole && roleRank(role) < roleRank(settings.exportRole)) return null;
  }
  return can(role, capability) ? role : null;
}

/** Express middleware factory: resolves project id from params and enforces a capability. */
export function guard(db: Db, capability: Capability) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const projectId = String(req.params.projectId ?? req.params.id ?? req.body?.projectId ?? '');
    if (!projectId) {
      res.status(400).json({ error: 'Missing project id' });
      return;
    }
    const role = requireCapability(db, projectId, req.user.id, capability);
    if (!role) {
      const existing = getRole(db, projectId, req.user.id);
      res.status(existing ? 403 : 404).json({ error: existing ? 'Insufficient permission' : 'Project not found' });
      return;
    }
    (req as Request & { projectRole?: Role }).projectRole = role;
    next();
  };
}

export function projectRoleOf(req: Request): Role {
  return (req as Request & { projectRole?: Role }).projectRole ?? 'viewer';
}
