import { create } from 'zustand';

type Theme = 'dark' | 'light';

function initialTheme(): Theme {
  try {
    const stored = localStorage.getItem('nova.theme');
    if (stored === 'light' || stored === 'dark') return stored;
  } catch { /* ignore */ }
  return 'dark';
}

interface UiState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
}

export const useUi = create<UiState>((set, get) => ({
  theme: initialTheme(),
  setTheme(theme) {
    set({ theme });
    try { localStorage.setItem('nova.theme', theme); } catch { /* ignore */ }
    document.documentElement.dataset.theme = theme;
  },
  toggleTheme() {
    get().setTheme(get().theme === 'dark' ? 'light' : 'dark');
  },
  paletteOpen: false,
  setPaletteOpen(open) { set({ paletteOpen: open }); },
  notificationsOpen: false,
  setNotificationsOpen(open) { set({ notificationsOpen: open }); },
  shortcutsOpen: false,
  setShortcutsOpen(open) { set({ shortcutsOpen: open }); },
}));
