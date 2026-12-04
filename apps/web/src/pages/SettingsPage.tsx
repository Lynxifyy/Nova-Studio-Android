import { useEffect, useState } from 'react';
import { AppShell, ShortcutsDialog } from '../components/AppShell';
import { Avatar, Button, Callout, Field, Switch, TextArea, TextInput, useToast } from '../components/ui';
import { Icon } from '../lib/icons';
import { useAuth } from '../store/auth';
import { useUi } from '../store/ui';

export default function SettingsPage() {
  const user = useAuth((state) => state.user);
  const updateProfile = useAuth((state) => state.updateProfile);
  const providers = useAuth((state) => state.providers);
  const loadProviders = useAuth((state) => state.loadProviders);
  const logout = useAuth((state) => state.logout);
  const theme = useUi((state) => state.theme);
  const setTheme = useUi((state) => state.setTheme);
  const toast = useToast();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [discoverable, setDiscoverable] = useState(user?.discoverable ?? true);
  const [saving, setSaving] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => { void loadProviders(); }, [loadProviders]);

  const save = async () => {
    setSaving(true);
    try {
      await updateProfile({ displayName, bio, discoverable });
      toast.push('Profile updated', 'success');
    } catch {
      toast.push('Could not update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell active="settings">
      <div className="page-inner">
        <div className="dash-hero">
          <div>
            <h1>Account settings</h1>
            <p>Manage how collaborators find you and how Nova Studio behaves.</p>
          </div>
        </div>

        <div className="settings-grid">
          <nav className="settings-nav">
            <button type="button" data-active="true"><Icon name="user-round" size={15} /> Profile</button>
            <button type="button" onClick={() => setShortcutsOpen(true)}><Icon name="code" size={15} /> Shortcuts</button>
            <button type="button" onClick={() => document.getElementById('security')?.scrollIntoView({ behavior: 'smooth' })}><Icon name="lock" size={15} /> Security</button>
            <button type="button" onClick={() => document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' })}><Icon name="info" size={15} /> About</button>
          </nav>

          <div className="col" style={{ gap: 18 }}>
            <section className="settings-card">
              <div className="row" style={{ gap: 14 }}>
                <Avatar name={user?.displayName ?? 'Nova'} color={user?.avatarColor ?? '#4c8dff'} size="xl" />
                <div>
                  <h3>{user?.displayName}</h3>
                  <div className="small subtle">@{user?.username} · {user?.provider ?? 'password'} account</div>
                  <div className="small subtle">{user?.email}</div>
                </div>
              </div>
              <div className="field-grid">
                <Field label="Display name">
                  <TextInput value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={64} />
                </Field>
                <Field label="Username">
                  <TextInput value={user?.username ?? ''} disabled />
                </Field>
              </div>
              <Field label="Short bio" hint="Shown on your profile when collaborators look you up.">
                <TextArea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={280} placeholder="Design systems, motion, and too much coffee." />
              </Field>
              <Switch checked={discoverable} onChange={setDiscoverable} label="Allow collaborators to find me by email" />
              <div className="row">
                <Button variant="primary" onClick={() => void save()} disabled={saving}>{saving ? <span className="spinner" /> : null} Save profile</Button>
                <span className="small subtle">Changes sync to every device.</span>
              </div>
            </section>

            <section className="settings-card">
              <h3>Appearance</h3>
              <div className="row" style={{ gap: 8 }}>
                <button type="button" className={`btn ${theme === 'dark' ? 'btn-tonal' : 'btn-outlined'}`} onClick={() => setTheme('dark')}><Icon name="sparkles" size={15} /> Dark (default)</button>
                <button type="button" className={`btn ${theme === 'light' ? 'btn-tonal' : 'btn-outlined'}`} onClick={() => setTheme('light')}><Icon name="circle" size={15} /> Light</button>
              </div>
              <p className="desc">Nova Studio uses Material Design 3 tokens with a dark-first charcoal palette and a blue accent.</p>
            </section>

            <section className="settings-card" id="security">
              <h3>Sign-in providers</h3>
              <div className="col" style={{ gap: 8 }}>
                {providers.map((provider) => (
                  <div key={provider.provider} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--outline)' }}>
                    <div className="row" style={{ gap: 10 }}>
                      <span className="icon-btn sm" style={{ background: 'var(--surface-2)' }}><Icon name={provider.provider === 'google' ? 'google' : provider.provider === 'discord' ? 'discord' : 'mail'} size={14} /></span>
                      <span className="small strong" style={{ textTransform: 'capitalize' }}>{provider.provider}</span>
                    </div>
                    <span className={`chip ${provider.configured ? 'success' : ''}`}>{provider.configured ? 'Connected' : 'Not configured'}</span>
                  </div>
                ))}
              </div>
              <Callout tone="info" icon="lock">
                Google and Discord use their official OAuth 2.0 flows and only activate when client credentials are present
                on the server. Proton does not publish a public OAuth/OpenID Connect provider, so Nova Studio does not fake it.
              </Callout>
              <div className="row">
                <Button variant="danger" onClick={() => { logout(); window.location.href = '/login'; }}><Icon name="arrow-left" size={14} /> Sign out</Button>
              </div>
            </section>

            <section className="settings-card" id="about">
              <h3>About Nova Studio</h3>
              <p className="desc">
                Version 1.3.0 · Canonical JSON UI document · Format adapters for Jetpack Compose, HTML/CSS/JS,
                Android XML, Material 3 tokens, Dear ImGui, SVG and JSON.
              </p>
              <div className="kbd-row"><span>Local-first storage</span><span className="small subtle">localStorage backup + server sync</span></div>
              <div className="kbd-row"><span>Real-time collaboration</span><span className="small subtle">WebSocket + CRDT-style op log</span></div>
              <div className="kbd-row"><span>Export previews</span><span className="small subtle">Chromium screenshots of the real renderer</span></div>
            </section>
          </div>
        </div>
      </div>
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </AppShell>
  );
}
