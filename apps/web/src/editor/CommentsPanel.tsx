import { useMemo, useState } from 'react';
import { findNode, getActiveScreen } from '@nova/core';
import { Avatar, Button, Segmented, TextArea, useToast } from '../components/ui';
import { Icon } from '../lib/icons';
import { useAuth } from '../store/auth';
import { useEditor } from '../store/editor';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export function CommentsPanel() {
  const doc = useEditor((state) => state.doc);
  const comments = useEditor((state) => state.comments);
  const selection = useEditor((state) => state.selection);
  const capabilities = useEditor((state) => state.capabilities);
  const addComment = useEditor((state) => state.addComment);
  const resolveComment = useEditor((state) => state.resolveComment);
  const deleteComment = useEditor((state) => state.deleteComment);
  const me = useAuth((state) => state.user);
  const toast = useToast();
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [attached, setAttached] = useState(true);

  const screen = doc ? getActiveScreen(doc) : null;
  const targetId = attached ? selection[0] ?? null : null;
  const targetNode = screen && targetId ? findNode(screen.nodes, targetId) : null;

  const threads = useMemo(() => {
    const filtered = comments.filter((comment) => {
      if (filter === 'open') return !comment.resolved;
      if (filter === 'resolved') return comment.resolved;
      return true;
    });
    const roots = filtered.filter((comment) => !comment.parentId);
    return roots.map((root) => ({ root, replies: comments.filter((comment) => comment.parentId === root.id) }));
  }, [comments, filter]);

  const submit = async () => {
    if (!body.trim()) return;
    try {
      await addComment(body.trim(), targetId);
      setBody('');
      toast.push('Comment added', 'success');
    } catch {
      toast.push('Could not add comment', 'error');
    }
  };

  const submitReply = async (parentId: string) => {
    if (!replyBody.trim()) return;
    try {
      await addComment(replyBody.trim(), targetId, parentId);
      setReplyBody('');
      setReplyTo(null);
    } catch {
      toast.push('Could not reply', 'error');
    }
  };

  return (
    <div className="panel-body" style={{ gap: 10 }}>
      <Segmented
        value={filter}
        onChange={setFilter}
        options={[{ value: 'open', label: 'Open' }, { value: 'resolved', label: 'Resolved' }, { value: 'all', label: 'All' }]}
      />

      {capabilities.comment ? (
        <div className="col" style={{ gap: 6, padding: 10, borderRadius: 10, background: 'var(--surface-1)', border: '1px solid var(--outline)' }}>
          <div className="row" style={{ gap: 6 }}>
            <Icon name="comment" size={13} style={{ color: 'var(--primary)' }} />
            <span className="tiny subtle grow">{targetNode ? `Attached to “${targetNode.name}”` : 'General project comment'}</span>
            <button type="button" className={`chip ${attached ? 'primary' : ''}`} onClick={() => setAttached(!attached)}>
              {attached ? 'Attached' : 'Unattached'}
            </button>
          </div>
          <TextArea value={body} onChange={(event) => setBody(event.target.value)} placeholder="Leave feedback… use @username to mention a collaborator" style={{ minHeight: 64 }} />
          <div className="row">
            <span className="spacer" />
            <Button size="sm" variant="primary" icon="plus" onClick={() => void submit()} disabled={!body.trim()}>Comment</Button>
          </div>
        </div>
      ) : <div className="callout warn"><Icon name="lock" size={14} /><div>Your role cannot comment on this project.</div></div>}

      {threads.length === 0 ? <div className="small subtle" style={{ padding: 16, textAlign: 'center' }}>No {filter === 'all' ? '' : filter} comments yet.</div> : null}

      {threads.map(({ root, replies }) => {
        const node = root.nodeId && screen ? findNode(screen.nodes, root.nodeId) : null;
        return (
          <div key={root.id} className={`comment ${root.resolved ? 'resolved' : ''}`}>
            <div className="comment-head">
              <Avatar name={root.author?.displayName ?? 'Nova'} color={root.author?.avatarColor ?? '#4c8dff'} />
              <span className="who">{root.author?.displayName ?? 'Nova'}</span>
              <span className="when">{timeAgo(root.createdAt)}</span>
            </div>
            {node ? <span className="comment-target"><Icon name="layers" size={10} /> {node.name}</span> : null}
            <div className="comment-body">{root.body}</div>
            <div className="comment-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReplyTo(replyTo === root.id ? null : root.id)}><Icon name="comment" size={11} /> Reply</button>
              {capabilities.comment ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void resolveComment(root.id, !root.resolved)}>
                  <Icon name={root.resolved ? 'rotate-ccw' : 'check'} size={11} /> {root.resolved ? 'Reopen' : 'Resolve'}
                </button>
              ) : null}
              {me?.id === root.author?.id || capabilities.manage ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void deleteComment(root.id)}><Icon name="trash" size={11} /></button>
              ) : null}
            </div>
            {replies.map((reply) => (
              <div key={reply.id} className="comment" style={{ background: 'var(--surface-2)', marginLeft: 12 }}>
                <div className="comment-head">
                  <Avatar name={reply.author?.displayName ?? 'Nova'} color={reply.author?.avatarColor ?? '#4c8dff'} />
                  <span className="who">{reply.author?.displayName ?? 'Nova'}</span>
                  <span className="when">{timeAgo(reply.createdAt)}</span>
                </div>
                <div className="comment-body">{reply.body}</div>
              </div>
            ))}
            {replyTo === root.id ? (
              <div className="col" style={{ gap: 6, marginLeft: 12 }}>
                <TextArea value={replyBody} onChange={(event) => setReplyBody(event.target.value)} placeholder="Reply… use @username to mention" style={{ minHeight: 48 }} />
                <div className="row"><span className="spacer" /><Button size="sm" variant="tonal" onClick={() => void submitReply(root.id)}>Send reply</Button></div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
