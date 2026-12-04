import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, Dialog, IconButton, Popover, Tooltip } from './ui';
import { Icon } from '../lib/icons';
import { useAuth } from '../store/auth';
import { useDashboard } from '../store/dashboard';
import { useUi } from '../store/ui';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function NotificationsMenu() {
  const notifications = useDashboard((state) => state.notifications);
  const markRead = useDashboard((state) => state.markNotificationsRead);
  const refresh = useDashboard((state) => state.refresh);
  const refreshNotifications = useDashboard((state) => state.refreshNotifications);
  const navigate = useNavigate();
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <Popover
      width={360}
      trigger={({ onClick, open }) => (
        <button type="button" className={`icon-btn ${open ? 'active' : ''}`} onClick={onClick} aria-label="Notifications" style={{ position: 'relative' }}>
          <Icon name="bell" size={17} />
          {unread > 0 ? (
            <span style={{ position: 'absolute', top: 5, right: 5, minWidth: 14, height: 14, padding: '0 3px', borderRadius: 999, background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 9, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{unread > 9 ? '9+' : unread}</span>
          ) : null}
        </button>
      )}
    >
      <div className="row" style={{ padding: '4px 4px 8px' }}>
        <span className="title-sm grow">Notifications</span>
        {unread > 0 ? <button type="button" className="tiny subtle" onClick={() => void markRead()}>Mark all read</button> : null}
      </div>
      <div style={{ maxHeight: 380, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {notifications.length === 0 ? <div className="small subtle" style={{ padding: 18, textAlign: 'center' }}>You are all caught up.</div> : null}
        {notifications.slice(0, 30).map((notification) => (
          <button
            key={notification.id}
            type="button"
            className="notif"
            data-unread={!notification.read}
            style={{ textAlign: 'left' }}
            onClick={async () => {
              if (!notification.read) await markRead([notification.id]);
              if (notification.projectId) {
                navigate(`/p/${notification.projectId}`);
                await refresh();
              }
            }}
          >
            <span className="icon-btn sm" style={{ pointerEvents: 'none' }}>
              <Icon name={notification.type === 'invitation' ? 'mail' : notification.type === 'comment' ? 'comment' : notification.type === 'access_revoked' ? 'lock' : 'bell'} size={14} />
            </span>
            <span className="info">
              <span className="t">{notification.title}</span>
              {notification.body ? <span className="b">{notification.body}</span> : null}
              <span className="when">{timeAgo(notification.createdAt)}</span>
            </span>
            {!notification.read ? <span className="badge-dot" style={{ marginTop: 6 }} /> : null}
          </button>
        ))}
      </div>
    </Popover>
  );
}

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const shortcuts: [string, string[]][] = [
    ['Select all', ['⌘', 'A']],
    ['Duplicate', ['⌘', 'D']],
    ['Copy / paste', ['⌘', 'C', 'V']],
    ['Group / ungroup', ['⌘', 'G', '⇧⌘G']],
    ['Undo / redo', ['⌘', 'Z', '⇧⌘Z']],
    ['Delete', ['⌫']],
    ['Nudge 1px / 10px', ['←↑→↓', '⇧']],
    ['Zoom in / out', ['⌘', '+', '⌘', '−']],
    ['Fit to screen', ['⇧', '1']],
    ['Command palette', ['⌘', 'K']],
    ['Save now', ['⌘', 'S']],
    ['Switch mode', ['⌘', '1', '⌘', '2', '⌘', '3']],
  ];
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts" description="Work faster in the editor." width="narrow">
      <div>
        {shortcuts.map(([label, keys]) => (
          <div key={label} className="kbd-row">
            <span>{label}</span>
            <span className="keys">
              {keys.map((key, index) => (
                key === '⇧' ? <span key={index} className="kbd">Shift</span>
                  : key === '⌘' ? <span key={index} className="kbd">Ctrl</span>
                    : <span key={index} className="kbd">{key}</span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

export function AppShell({ children, active }: { children: React.ReactNode; active: 'projects' | 'settings' }) {
  const user = useAuth((state) => state.user);
  const logout = useAuth((state) => state.logout);
  const theme = useUi((state) => state.theme);
  const toggleTheme = useUi((state) => state.toggleTheme);
  const shortcutsOpen = useUi((state) => state.shortcutsOpen);
  const setShortcutsOpen = useUi((state) => state.setShortcutsOpen);
  const refresh = useDashboard((state) => state.refresh);
  const refreshNotifications = useDashboard((state) => state.refreshNotifications);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const poll = window.setInterval(() => { void refreshNotifications(); }, 30_000);
    const onFocus = () => { void refreshNotifications(); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('focus', onFocus);
    };
  }, [refreshNotifications]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
        event.preventDefault();
        useUi.getState().setPaletteOpen(true);
      }
      if ((event.metaKey || event.ctrlKey) && event.key === '/') {
        event.preventDefault();
        setShortcutsOpen(true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [setShortcutsOpen]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="brand" style={{ color: 'inherit', textDecoration: 'none' }}>
          <span className="brand-mark">N</span>
          <span className="brand-name">Nova Studio <span>· design OS</span></span>
        </Link>
        <nav className="row" style={{ gap: 2, marginLeft: 12 }}>
          <Link to="/" className="btn btn-ghost btn-sm" style={{ background: active === 'projects' ? 'var(--surface-2)' : undefined, color: active === 'projects' ? 'var(--text)' : undefined }}>
            <Icon name="folder" size={14} /> Projects
          </Link>
          <Link to="/settings" className="btn btn-ghost btn-sm" style={{ background: active === 'settings' ? 'var(--surface-2)' : undefined, color: active === 'settings' ? 'var(--text)' : undefined }}>
            <Icon name="settings" size={14} /> Settings
          </Link>
        </nav>
        <span className="spacer" />
        <Tooltip label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          <button type="button" className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme">
            <Icon name={theme === 'dark' ? 'sparkles' : 'circle'} size={16} />
          </button>
        </Tooltip>
        <NotificationsMenu />
        <span className="toolbar-sep" />
        <Popover
          width={240}
          trigger={({ onClick, open }) => (
            <button type="button" className="row" onClick={onClick} style={{ gap: 8, padding: '3px 6px 3px 3px', borderRadius: 999, background: open ? 'var(--surface-2)' : 'transparent' }}>
              <Avatar name={user?.displayName ?? 'Nova'} color={user?.avatarColor ?? '#4c8dff'} size="lg" />
              <span className="col" style={{ gap: 0, alignItems: 'flex-start' }}>
                <span className="small strong">{user?.displayName}</span>
                <span className="tiny subtle">@{user?.username}</span>
              </span>
              <Icon name="chevron-down" size={13} style={{ color: 'var(--text-3)' }} />
            </button>
          )}
        >
          <div style={{ padding: '4px 6px 8px', borderBottom: '1px solid var(--outline)', marginBottom: 4 }}>
            <div className="small strong">{user?.displayName}</div>
            <div className="tiny subtle">{user?.email ?? `@${user?.username}`}</div>
          </div>
          <button type="button" className="menu-item" onClick={() => navigate('/settings')}><Icon name="settings" size={14} /> Account settings</button>
          <button type="button" className="menu-item" onClick={() => setShortcutsOpen(true)}><Icon name="code" size={14} /> Keyboard shortcuts</button>
          <div className="menu-sep" />
          <button type="button" className="menu-item danger" onClick={() => { logout(); navigate('/login'); }}><Icon name="arrow-left" size={14} /> Sign out</button>
        </Popover>
      </header>
      <div className="main-area">
        <nav className="rail">
          <Link to="/" className={`rail-item ${active === 'projects' ? 'active' : ''}`} style={{ textDecoration: 'none' }}>
            <Icon name="folder" size={18} />
            <span>Projects</span>
          </Link>
          <Link to="/settings" className={`rail-item ${active === 'settings' ? 'active' : ''}`} style={{ textDecoration: 'none' }}>
            <Icon name="user-round" size={18} />
            <span>Account</span>
          </Link>
          <span className="rail-sep" />
          <button type="button" className="rail-item" onClick={() => setShortcutsOpen(true)}>
            <Icon name="code" size={18} />
            <span>Keys</span>
          </button>
          <a className="rail-item" href="https://github.com/Lynxifyy/Nova-Studio-Android" target="_blank" rel="noreferrer">
            <Icon name="github" size={18} />
            <span>Source</span>
          </a>
        </nav>
        <main className="page" key={location.pathname}>
          {children}
        </main>
      </div>
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <Button className="hidden" onClick={() => void refresh()}>noop</Button>
    </div>
  );
}
