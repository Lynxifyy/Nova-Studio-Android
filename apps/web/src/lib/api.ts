import type { FormatId, NovaDocument } from '@nova/core';

export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

const TOKEN_KEY = 'nova.token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage may be unavailable */
  }
}

export class ApiError extends Error {
  status: number;
  issues?: { path: string; message: string }[];
  constructor(status: number, message: string, issues?: { path: string; message: string }[]) {
    super(message);
    this.status = status;
    this.issues = issues;
  }
}

async function request<T>(path: string, options: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
  const token = options.token === undefined ? getToken() : options.token;
  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }
  if (!response.ok) {
    const record = (payload ?? {}) as { error?: string; issues?: { path: string; message: string }[] };
    throw new ApiError(response.status, record.error ?? `Request failed (${response.status})`, record.issues);
  }
  return payload as T;
}

/* ------------------------------------------------------------------- types */

export interface User {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  bio?: string;
  provider?: string;
  email?: string | null;
  discoverable?: boolean;
}

export type Role = 'owner' | 'admin' | 'editor' | 'commenter' | 'viewer';

export interface Capabilities {
  edit: boolean;
  comment: boolean;
  invite: boolean;
  manage: boolean;
  export: boolean;
  delete: boolean;
}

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
  online?: number;
  hasCollaboratorsOnline?: boolean;
}

export interface ProjectDetail {
  project: ProjectSummary & { doc: NovaDocument; rev: number };
  members: (User & { role: Role; addedAt: string })[];
  invitations: Invitation[];
  shareLinks: { id: string; token: string; role: Role; enabled: boolean; createdAt: string }[];
  presence: Presence[];
  capabilities: Capabilities;
  versions: { id: string; label: string; createdAt: string; createdBy: string | null }[];
}

export interface Presence {
  userId: string;
  name: string;
  color: string;
  selection: string[];
  cursor: { x: number; y: number } | null;
  editingNode: string | null;
}

export interface Invitation {
  id: string;
  projectId: string;
  projectName: string;
  role: Role;
  status: string;
  message: string;
  createdAt: string;
  inviter: User | null;
  invitee: User | null;
}

export interface Comment {
  id: string;
  projectId: string;
  screenId: string | null;
  nodeId: string | null;
  body: string;
  parentId: string | null;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
  author: User | null;
}

export interface Notification {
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

export interface Asset {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
}

export interface ExportJob {
  id: string;
  projectId: string;
  status: 'queued' | 'running' | 'done' | 'error';
  progress: number;
  message: string;
  error: string | null;
  fileName: string | null;
  sizeBytes: number;
  manifest: {
    files: { path: string; bytes: number; sha256: string }[];
    previews: { path: string; device: string; width: number; height: number; generated: boolean; error?: string }[];
    warnings: string[];
    totals: { files: number; bytes: number };
  } | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface ExportRequest {
  format: FormatId;
  screenIds?: string[];
  includePreviews: boolean;
  includeAssets: boolean;
  includeDocumentation: boolean;
  exportName?: string;
  packageName?: string;
  previewTargets?: { id: string; category: 'phone' | 'tablet' | 'custom' | 'landscape'; label: string; width: number; height: number; scale: number }[];
}

/* --------------------------------------------------------------------- api */

export const api = {
  auth: {
    register: (body: { email: string; username: string; displayName: string; password: string }) =>
      request<{ token: string; user: User }>('/api/auth/register', { method: 'POST', body }),
    login: (body: { email: string; password: string }) =>
      request<{ token: string; user: User }>('/api/auth/login', { method: 'POST', body }),
    me: () => request<{ user: User }>('/api/auth/me'),
    updateProfile: (body: { displayName?: string; bio?: string; discoverable?: boolean }) =>
      request<{ user: User }>('/api/auth/profile', { method: 'PATCH', body }),
    providers: () => request<{ providers: { provider: string; configured: boolean; reason: string | null }[] }>('/api/auth/providers'),
    oauthStart: (provider: string) => request<{ url: string }>(`/api/auth/oauth/${provider}/start`),
  },
  users: {
    search: (query: string) => request<{ users: User[] }>(`/api/users/search?q=${encodeURIComponent(query)}`),
    byUsername: (username: string) => request<{ user: User }>(`/api/users/${encodeURIComponent(username)}`),
  },
  projects: {
    list: () => request<{ projects: ProjectSummary[] }>('/api/projects'),
    create: (body: { name: string; description?: string; template?: 'blank' | 'starter'; format?: string }) =>
      request<{ project: ProjectSummary }>('/api/projects', { method: 'POST', body }),
    import: (body: { name?: string; files: { path: string; content: string }[] }) =>
      request<{ project: ProjectSummary; warnings: { message: string }[]; approximate: boolean }>('/api/projects/import', { method: 'POST', body }),
    get: (projectId: string) => request<ProjectDetail>(`/api/projects/${projectId}`),
    update: (projectId: string, body: Record<string, unknown>) =>
      request<{ project: ProjectSummary }>(`/api/projects/${projectId}`, { method: 'PATCH', body }),
    remove: (projectId: string) => request<{ ok: boolean }>(`/api/projects/${projectId}`, { method: 'DELETE' }),
    duplicate: (projectId: string) => request<{ project: ProjectSummary }>(`/api/projects/${projectId}/duplicate`, { method: 'POST' }),
    sync: (projectId: string, ops: unknown[], baseRev?: number) =>
      request<{ rev: number; doc?: NovaDocument; clocks?: unknown; lamport?: number }>(`/api/projects/${projectId}/sync`, { method: 'POST', body: { ops, baseRev } }),
    members: (projectId: string) => request<{ members: (User & { role: Role })[]; presence: Presence[] }>(`/api/projects/${projectId}/members`),
    setMemberRole: (projectId: string, userId: string, role: Role) =>
      request<{ members: (User & { role: Role })[] }>(`/api/projects/${projectId}/members/${userId}`, { method: 'PATCH', body: { role } }),
    removeMember: (projectId: string, userId: string) =>
      request<{ members: (User & { role: Role })[] }>(`/api/projects/${projectId}/members/${userId}`, { method: 'DELETE' }),
    invite: (projectId: string, body: { identifier: string; role: Role; message?: string }) =>
      request<{ invitation: Invitation }>(`/api/projects/${projectId}/invitations`, { method: 'POST', body }),
    sentInvitations: (projectId: string) => request<{ invitations: Invitation[] }>(`/api/projects/${projectId}/invitations`),
    cancelInvitation: (projectId: string, invitationId: string) =>
      request<{ ok: boolean }>(`/api/projects/${projectId}/invitations/${invitationId}`, { method: 'DELETE' }),
    shareLinks: (projectId: string) => request<{ links: { id: string; token: string; role: Role; enabled: boolean; createdAt: string }[] }>(`/api/projects/${projectId}/share-links`),
    createShareLink: (projectId: string, role: Role) =>
      request<{ link: { id: string; token: string; role: Role } }>(`/api/projects/${projectId}/share-links`, { method: 'POST', body: { role } }),
    revokeShareLink: (projectId: string, linkId: string) =>
      request<{ ok: boolean }>(`/api/projects/${projectId}/share-links/${linkId}`, { method: 'DELETE' }),
    joinLink: (token: string) => request<{ projectId: string; role: Role }>(`/api/share/${token}/join`, { method: 'POST' }),
    comments: (projectId: string) => request<{ comments: Comment[] }>(`/api/projects/${projectId}/comments`),
    addComment: (projectId: string, body: { body: string; screenId?: string | null; nodeId?: string | null; parentId?: string | null }) =>
      request<{ comment: Comment }>(`/api/projects/${projectId}/comments`, { method: 'POST', body }),
    updateComment: (projectId: string, commentId: string, body: { body?: string; resolved?: boolean }) =>
      request<{ comment: Comment }>(`/api/projects/${projectId}/comments/${commentId}`, { method: 'PATCH', body }),
    deleteComment: (projectId: string, commentId: string) =>
      request<{ ok: boolean }>(`/api/projects/${projectId}/comments/${commentId}`, { method: 'DELETE' }),
    versions: (projectId: string) => request<{ versions: { id: string; label: string; createdAt: string; createdBy: string | null }[] }>(`/api/projects/${projectId}/versions`),
    createVersion: (projectId: string, label?: string) =>
      request<{ version: { id: string; label: string; createdAt: string } }>(`/api/projects/${projectId}/versions`, { method: 'POST', body: { label } }),
    restoreVersion: (projectId: string, versionId: string) =>
      request<{ ok: boolean; doc: NovaDocument }>(`/api/projects/${projectId}/versions/${versionId}/restore`, { method: 'POST' }),
    assets: (projectId: string) => request<{ assets: Asset[] }>(`/api/projects/${projectId}/assets`),
    uploadAsset: (projectId: string, body: { name: string; mime: string; dataBase64: string }) =>
      request<{ asset: Asset }>(`/api/projects/${projectId}/assets`, { method: 'POST', body }),
    deleteAsset: (projectId: string, assetId: string) =>
      request<{ ok: boolean }>(`/api/projects/${projectId}/assets/${assetId}`, { method: 'DELETE' }),
    exportProject: (projectId: string, body: ExportRequest) =>
      request<{ job: ExportJob }>(`/api/projects/${projectId}/exports`, { method: 'POST', body }),
    exports: (projectId: string) => request<{ jobs: ExportJob[] }>(`/api/projects/${projectId}/exports`),
    exportJob: (jobId: string) => request<{ job: ExportJob }>(`/api/exports/${jobId}`),
    downloadUrl: (jobId: string) => `${API_BASE}/api/exports/${jobId}/download`,
  },
  invitations: {
    list: () => request<{ invitations: Invitation[] }>('/api/invitations'),
    accept: (invitationId: string) => request<{ invitation: Invitation }>(`/api/invitations/${invitationId}/accept`, { method: 'POST' }),
    decline: (invitationId: string) => request<{ invitation: Invitation }>(`/api/invitations/${invitationId}/decline`, { method: 'POST' }),
  },
  notifications: {
    list: () => request<{ notifications: Notification[] }>('/api/notifications'),
    markRead: (ids?: string[]) => request<{ notifications: Notification[] }>('/api/notifications/read', { method: 'POST', body: { ids } }),
  },
};

export function assetUrl(projectId: string, assetId: string): string {
  const token = getToken();
  return `${API_BASE}/api/projects/${projectId}/assets/${assetId}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
}

export async function downloadExport(jobId: string, fileName: string, token: string | null): Promise<void> {
  const response = await fetch(`${API_BASE}/api/exports/${jobId}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
