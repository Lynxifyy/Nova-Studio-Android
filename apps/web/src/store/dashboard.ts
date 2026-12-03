import { create } from 'zustand';
import { api, ApiError, type Invitation, type Notification, type ProjectSummary } from '../lib/api';

export type ProjectFilter = 'all' | 'favorites' | 'shared' | 'archived' | 'recent';
export type ProjectSort = 'updated' | 'created' | 'name' | 'format';

interface DashboardState {
  projects: ProjectSummary[];
  invitations: Invitation[];
  notifications: Notification[];
  loading: boolean;
  error: string | null;
  query: string;
  filter: ProjectFilter;
  sort: ProjectSort;
  refresh: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  setQuery: (query: string) => void;
  setFilter: (filter: ProjectFilter) => void;
  setSort: (sort: ProjectSort) => void;
  createProject: (input: { name: string; description?: string; template?: 'blank' | 'starter'; format?: string }) => Promise<ProjectSummary | null>;
  duplicateProject: (projectId: string) => Promise<ProjectSummary | null>;
  deleteProject: (projectId: string) => Promise<void>;
  updateProject: (projectId: string, patch: Record<string, unknown>) => Promise<void>;
  acceptInvitation: (invitationId: string) => Promise<void>;
  declineInvitation: (invitationId: string) => Promise<void>;
  markNotificationsRead: (ids?: string[]) => Promise<void>;
  pushNotification: (notification: Notification) => void;
}

export const useDashboard = create<DashboardState>((set, get) => ({
  projects: [],
  invitations: [],
  notifications: [],
  loading: false,
  error: null,
  query: '',
  filter: 'all',
  sort: 'updated',

  async refresh() {
    set({ loading: true, error: null });
    try {
      const [projects, invitations, notifications] = await Promise.all([
        api.projects.list(),
        api.invitations.list(),
        api.notifications.list(),
      ]);
      set({ projects: projects.projects, invitations: invitations.invitations, notifications: notifications.notifications, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof ApiError ? error.message : 'Unable to load projects' });
    }
  },

  async refreshNotifications() {
    try {
      const { notifications } = await api.notifications.list();
      set({ notifications });
    } catch { /* ignore */ }
  },

  setQuery(query) { set({ query }); },
  setFilter(filter) { set({ filter }); },
  setSort(sort) { set({ sort }); },

  async createProject(input) {
    try {
      const { project } = await api.projects.create(input);
      set({ projects: [project, ...get().projects] });
      return project;
    } catch (error) {
      set({ error: error instanceof ApiError ? error.message : 'Could not create project' });
      return null;
    }
  },

  async duplicateProject(projectId) {
    try {
      const { project } = await api.projects.duplicate(projectId);
      set({ projects: [project, ...get().projects] });
      return project;
    } catch {
      return null;
    }
  },

  async deleteProject(projectId) {
    await api.projects.remove(projectId);
    set({ projects: get().projects.filter((p) => p.id !== projectId) });
  },

  async updateProject(projectId, patch) {
    const { project } = await api.projects.update(projectId, patch);
    set({ projects: get().projects.map((p) => (p.id === projectId ? { ...p, ...project } : p)) });
  },

  async acceptInvitation(invitationId) {
    const { invitation } = await api.invitations.accept(invitationId);
    set({ invitations: get().invitations.filter((i) => i.id !== invitationId) });
    await get().refresh();
  },

  async declineInvitation(invitationId) {
    await api.invitations.decline(invitationId);
    set({ invitations: get().invitations.filter((i) => i.id !== invitationId) });
  },

  async markNotificationsRead(ids) {
    const { notifications } = await api.notifications.markRead(ids);
    set({ notifications });
  },

  pushNotification(notification) {
    set({ notifications: [notification, ...get().notifications] });
  },
}));

export function visibleProjects(state: DashboardState): ProjectSummary[] {
  const query = state.query.trim().toLowerCase();
  let list = state.projects;
  if (state.filter === 'favorites') list = list.filter((p) => p.favorite && !p.archived);
  else if (state.filter === 'shared') list = list.filter((p) => p.role !== 'owner' && !p.archived);
  else if (state.filter === 'archived') list = list.filter((p) => p.archived);
  else if (state.filter === 'recent') list = [...list].filter((p) => !p.archived).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, 8);
  else list = list.filter((p) => !p.archived);
  if (query) {
    list = list.filter((p) => p.name.toLowerCase().includes(query) || p.description.toLowerCase().includes(query) || p.format.toLowerCase().includes(query));
  }
  const sorted = [...list];
  if (state.sort === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name));
  else if (state.sort === 'created') sorted.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  else if (state.sort === 'format') sorted.sort((a, b) => a.format.localeCompare(b.format));
  else sorted.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return sorted;
}
