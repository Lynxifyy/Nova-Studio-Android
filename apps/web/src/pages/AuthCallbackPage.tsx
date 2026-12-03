import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { setToken } from '../lib/api';
import { useAuth } from '../store/auth';

export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = params.get('token');
    if (!token) {
      setError('The sign-in provider did not return a session token.');
      return;
    }
    setToken(token);
    void useAuth.getState().init().then(() => {
      navigate('/', { replace: true });
    });
  }, [navigate]);

  return (
    <div className="center" style={{ height: '100%', flexDirection: 'column', gap: 14 }}>
      <span className="brand-mark">N</span>
      {error ? <div className="form-error">{error}</div> : <span className="spinner" />}
      <span className="small subtle">{error ? 'Return to sign in.' : 'Completing sign-in…'}</span>
      {error ? <button type="button" className="btn btn-primary" onClick={() => navigate('/login')}>Back to sign in</button> : null}
    </div>
  );
}
