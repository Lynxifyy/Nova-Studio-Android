import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { Icon } from '../lib/icons';

export default function InvitePage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState<'joining' | 'done' | 'error'>('joining');
  const [message, setMessage] = useState('');
  const [projectId, setProjectId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const result = await api.projects.joinLink(token);
        setProjectId(result.projectId);
        setState('done');
        setTimeout(() => navigate(`/p/${result.projectId}`, { replace: true }), 900);
      } catch (error) {
        setState('error');
        setMessage(error instanceof ApiError ? error.message : 'This invitation link is invalid.');
      }
    })();
  }, [token, navigate]);

  return (
    <div className="center" style={{ height: '100%', flexDirection: 'column', gap: 14, padding: 24 }}>
      <span className="brand-mark">N</span>
      {state === 'joining' ? <><span className="spinner" /><span className="small subtle">Joining project…</span></> : null}
      {state === 'done' ? (
        <>
          <span className="icon-btn lg" style={{ background: 'var(--primary-container)', color: 'var(--primary)' }}><Icon name="check" size={20} /></span>
          <span className="title">You are in</span>
          <span className="small subtle">Opening the project…</span>
          {projectId ? <button type="button" className="btn btn-primary" onClick={() => navigate(`/p/${projectId}`)}>Open now</button> : null}
        </>
      ) : null}
      {state === 'error' ? (
        <>
          <span className="icon-btn lg" style={{ background: 'rgba(255,107,107,0.14)', color: 'var(--danger)' }}><Icon name="x" size={20} /></span>
          <span className="title">Unable to join</span>
          <span className="small subtle">{message}</span>
          <button type="button" className="btn btn-outlined" onClick={() => navigate('/')}>Back to projects</button>
        </>
      ) : null}
    </div>
  );
}
