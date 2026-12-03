import { create } from 'zustand';
import { api, ApiError, getToken, setToken, type User } from '../lib/api';

interface AuthState {
  user: User | null;
  token: string | null;
  ready: boolean;
  loading: boolean;
  error: string | null;
  providers: { provider: string; configured: boolean; reason: string | null }[];
  init: () => Promise<void>;
  login: (email: string, password: string) => Promise<boolean>;
  register: (input: { email: string; username: string; displayName: string; password: string }) => Promise<boolean>;
  logout: () => void;
  updateProfile: (input: { displayName?: string; bio?: string; discoverable?: boolean }) => Promise<void>;
  loadProviders: () => Promise<void>;
  clearError: () => void;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  token: getToken(),
  ready: false,
  loading: false,
  error: null,
  providers: [],
  async init() {
    const token = getToken();
    if (!token) {
      set({ ready: true, user: null, token: null });
      return;
    }
    try {
      const { user } = await api.auth.me();
      set({ user, token, ready: true });
    } catch {
      setToken(null);
      set({ user: null, token: null, ready: true });
    }
  },
  async login(email, password) {
    set({ loading: true, error: null });
    try {
      const result = await api.auth.login({ email, password });
      setToken(result.token);
      set({ user: result.user, token: result.token, loading: false, ready: true });
      return true;
    } catch (error) {
      set({ loading: false, error: error instanceof ApiError ? error.message : 'Sign-in failed' });
      return false;
    }
  },
  async register(input) {
    set({ loading: true, error: null });
    try {
      const result = await api.auth.register(input);
      setToken(result.token);
      set({ user: result.user, token: result.token, loading: false, ready: true });
      return true;
    } catch (error) {
      set({ loading: false, error: error instanceof ApiError ? error.message : 'Registration failed' });
      return false;
    }
  },
  logout() {
    setToken(null);
    set({ user: null, token: null, error: null });
  },
  async updateProfile(input) {
    const { user } = await api.auth.updateProfile(input);
    set({ user });
  },
  async loadProviders() {
    if (get().providers.length) return;
    try {
      const { providers } = await api.auth.providers();
      set({ providers });
    } catch {
      set({ providers: [] });
    }
  },
  clearError() {
    set({ error: null });
  },
}));
