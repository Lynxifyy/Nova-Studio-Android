import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './store/auth';
import { useUi } from './store/ui';
import LoginPage from './pages/LoginPage';
import AuthCallbackPage from './pages/AuthCallbackPage';
import DashboardPage from './pages/DashboardPage';

const EditorPage = lazy(() => import('./pages/EditorPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const InvitePage = lazy(() => import('./pages/InvitePage'));

function Protected({ children }: { children: React.ReactNode }) {
  const ready = useAuth((state) => state.ready);
  const user = useAuth((state) => state.user);
  const location = useLocation();
  if (!ready) {
    return (
      <div className="center" style={{ height: '100%', flexDirection: 'column', gap: 14 }}>
        <span className="brand-mark">N</span>
        <span className="spinner" />
        <span className="small subtle">Starting Nova Studio…</span>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return <>{children}</>;
}

export default function App() {
  const init = useAuth((state) => state.init);
  const theme = useUi((state) => state.theme);
  useEffect(() => { void init(); }, [init]);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  return (
    <Suspense fallback={<div className="center" style={{ height: '100%', flexDirection: 'column', gap: 14 }}><span className="brand-mark">N</span><span className="spinner" /><span className="small subtle">Loading workspace…</span></div>}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/invite/:token" element={<Protected><InvitePage /></Protected>} />
        <Route path="/" element={<Protected><DashboardPage /></Protected>} />
        <Route path="/p/:projectId" element={<Protected><EditorPage /></Protected>} />
        <Route path="/settings" element={<Protected><SettingsPage /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
