import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Callout, Field, TextInput, Tooltip } from '../components/ui';
import { Icon } from '../lib/icons';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../store/auth';

type Mode = 'signin' | 'signup';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuth((state) => state.user);
  const login = useAuth((state) => state.login);
  const register = useAuth((state) => state.register);
  const loading = useAuth((state) => state.loading);
  const error = useAuth((state) => state.error);
  const providers = useAuth((state) => state.providers);
  const loadProviders = useAuth((state) => state.loadProviders);

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [oauthError, setOauthError] = useState<string | null>(null);

  useEffect(() => { void loadProviders(); }, [loadProviders]);
  useEffect(() => {
    if (user) {
      const target = (location.state as { from?: string } | null)?.from ?? '/';
      navigate(target, { replace: true });
    }
  }, [user, navigate, location.state]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (mode === 'signin') {
      await login(email.trim(), password);
    } else {
      const ok = await register({ email: email.trim(), password, username: username.trim(), displayName: displayName.trim() || username.trim() });
      if (!ok) return;
    }
    navigate('/');
  };

  const startOAuth = async (provider: string) => {
    setOauthError(null);
    try {
      const { url } = await api.auth.oauthStart(provider);
      window.location.href = url;
    } catch (oauthFailure) {
      setOauthError(oauthFailure instanceof ApiError ? oauthFailure.message : 'Sign-in provider unavailable');
    }
  };

  const providerState = (id: string) => providers.find((p) => p.provider === id);

  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <div className="brand" style={{ position: 'relative', zIndex: 1 }}>
          <span className="brand-mark">N</span>
          <span className="brand-name">Nova Studio <span>· design OS</span></span>
        </div>
        <div className="preview-stack">
          <div className="auth-phone"><i /><i /><span className="block" /><i /><i /></div>
          <div className="auth-phone"><i /><i /><span className="block" /><span className="block" /><i /></div>
        </div>
        <div style={{ position: 'relative', zIndex: 1, maxWidth: 460 }}>
          <div className="display">Design interfaces.<br />Ship real code.</div>
          <p className="muted" style={{ marginTop: 14, fontSize: 14, lineHeight: 1.6 }}>
            A visual creation environment for Compose, HTML, Android XML, Dear ImGui and JSON —
            with glassmorphism, device previews, interactive testing and live collaboration.
          </p>
          <div className="row" style={{ marginTop: 18, gap: 14, flexWrap: 'wrap' }}>
            <span className="chip primary"><Icon name="sparkles" size={12} /> Glass design system</span>
            <span className="chip"><Icon name="smartphone" size={12} /> Real device previews</span>
            <span className="chip"><Icon name="users" size={12} /> Live collaboration</span>
          </div>
        </div>
      </aside>

      <section className="auth-form-side">
        <form className="auth-card" onSubmit={submit}>
          <div>
            <h1>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h1>
            <p className="sub">{mode === 'signin' ? 'Sign in to open your projects.' : 'Start building in under a minute.'}</p>
          </div>

          <div className="oauth-row">
            <button type="button" className="oauth-btn" disabled={!providerState('google')?.configured} onClick={() => void startOAuth('google')}>
              <Icon name="google" size={16} />
              Continue with Google
              {!providerState('google')?.configured ? <Tooltip label={providerState('google')?.reason ?? 'Not configured'} side="right"><span className="prov">not configured</span></Tooltip> : null}
            </button>
            <button type="button" className="oauth-btn" disabled={!providerState('discord')?.configured} onClick={() => void startOAuth('discord')}>
              <Icon name="discord" size={16} />
              Continue with Discord
              {!providerState('discord')?.configured ? <Tooltip label={providerState('discord')?.reason ?? 'Not configured'} side="right"><span className="prov">not configured</span></Tooltip> : null}
            </button>
            {providerState('proton') ? (
              <button type="button" className="oauth-btn" disabled>
                <Icon name="mail" size={16} />
                Proton
                <Tooltip label={providerState('proton')?.reason ?? 'Unavailable'} side="right"><span className="prov">no public OAuth</span></Tooltip>
              </button>
            ) : null}
          </div>

          <div className="divider-text">or use email</div>

          {mode === 'signup' ? (
            <>
              <Field label="Display name">
                <TextInput value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Ada Lovelace" autoComplete="name" required />
              </Field>
              <Field label="Username" hint="Used to find and invite you. Letters, numbers, dot, dash and underscore.">
                <TextInput value={username} onChange={(event) => setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))} placeholder="ada" autoComplete="username" required minLength={3} />
              </Field>
            </>
          ) : null}

          <Field label="Email or username">
            <TextInput value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" required />
          </Field>
          <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>
            <TextInput type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required minLength={mode === 'signup' ? 8 : 1} />
          </Field>

          {error ? <div className="form-error">{error}</div> : null}
          {oauthError ? <div className="form-error">{oauthError}</div> : null}

          <Button type="submit" variant="primary" size="lg" className="btn-block" disabled={loading}>
            {loading ? <span className="spinner" /> : <Icon name={mode === 'signin' ? 'arrow-right' : 'plus'} size={16} />}
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </Button>

          <div className="auth-switch">
            {mode === 'signin' ? 'New to Nova Studio? ' : 'Already have an account? '}
            <button type="button" className="strong" style={{ color: 'var(--primary)' }} onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); useAuth.getState().clearError(); }}>
              {mode === 'signin' ? 'Create an account' : 'Sign in'}
            </button>
          </div>

          <Callout tone="info" icon="lock">
            Sessions use signed tokens stored in your browser. Passwords are hashed with scrypt on the server.
            Cloud sync works with any account; local projects remain usable if the server is unreachable.
          </Callout>
        </form>
      </section>
    </div>
  );
}
