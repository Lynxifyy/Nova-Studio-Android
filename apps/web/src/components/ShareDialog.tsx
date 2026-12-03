import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar, Button, Callout, Dialog, Field, IconButton, Select, Tabs, TextInput, useToast } from './ui';
import { Icon } from '../lib/icons';
import { api, ApiError, type Invitation, type ProjectDetail, type Role, type User } from '../lib/api';
import { useAuth } from '../store/auth';

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
  { value: 'commenter', label: 'Commenter' },
  { value: 'viewer', label: 'Viewer' },
];

const ROLE_DESCRIPTION: Record<Role, string> = {
  owner: 'Full control, including deletion and ownership transfer.',
  admin: 'Edit, invite collaborators, manage settings and export.',
  editor: 'Edit the document, preview devices, test and export.',
  commenter: 'View and comment without editing the document.',
  viewer: 'View only.',
};

export function ShareDialog({ projectId, projectName, open, onClose }: { projectId: string; projectName: string; open: boolean; onClose: () => void }) {
  const me = useAuth((state) => state.user);
  const toast = useToast();
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [tab, setTab] = useState<'people' | 'link'>('people');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  const [inviteRole, setInviteRole] = useState<Role>('editor');
  const [inviting, setInviting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linkRole, setLinkRole] = useState<Role>('viewer');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api.projects.get(projectId);
      setDetail(data);
    } catch (loadError) {
      setError(loadError instanceof ApiError ? loadError.message : 'Could not load collaborators');
    }
  }, [projectId]);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    searchTimer.current = setTimeout(async () => {
      try {
        const { users } = await api.users.search(query.trim());
        setResults(users);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 260);
    return () => { if (searchTimer.current) clearTimeout(searchTimer.current); };
  }, [query]);

  const memberIds = useMemo(() => new Set((detail?.members ?? []).map((member) => member.id)), [detail]);
  const pendingIds = useMemo(() => new Set((detail?.invitations ?? []).map((invitation) => invitation.invitee?.id ?? '')), [detail]);
  const canInvite = detail?.capabilities.invite ?? false;
  const canManage = detail?.capabilities.manage ?? false;

  const invite = async (user: User) => {
    setInviting(user.id);
    setError(null);
    try {
      await api.projects.invite(projectId, { identifier: user.username, role: inviteRole });
      toast.push(`Invitation sent to ${user.displayName}`, 'success');
      await refresh();
    } catch (inviteError) {
      setError(inviteError instanceof ApiError ? inviteError.message : 'Could not send invitation');
    } finally {
      setInviting(null);
    }
  };

  const changeRole = async (userId: string, role: Role) => {
    try {
      const { members } = await api.projects.setMemberRole(projectId, userId, role);
      setDetail((current) => (current ? { ...current, members: members as ProjectDetail['members'] } : current));
      toast.push('Permission updated', 'success');
    } catch (changeError) {
      toast.push(changeError instanceof ApiError ? changeError.message : 'Could not change role', 'error');
    }
  };

  const remove = async (userId: string) => {
    try {
      const { members } = await api.projects.removeMember(projectId, userId);
      setDetail((current) => (current ? { ...current, members: members as ProjectDetail['members'] } : current));
      toast.push('Collaborator removed');
    } catch (removeError) {
      toast.push(removeError instanceof ApiError ? removeError.message : 'Could not remove collaborator', 'error');
    }
  };

  const cancelInvitation = async (invitation: Invitation) => {
    try {
      await api.projects.cancelInvitation(projectId, invitation.id);
      await refresh();
    } catch {
      toast.push('Could not cancel invitation', 'error');
    }
  };

  const createLink = async () => {
    try {
      const { link } = await api.projects.createShareLink(projectId, linkRole);
      await refresh();
      const url = `${window.location.origin}/invite/${link.token}`;
      await navigator.clipboard.writeText(url).catch(() => undefined);
      toast.push('Invite link created and copied', 'success');
    } catch (linkError) {
      toast.push(linkError instanceof ApiError ? linkError.message : 'Could not create link', 'error');
    }
  };

  const revokeLink = async (linkId: string) => {
    await api.projects.revokeShareLink(projectId, linkId);
    await refresh();
  };

  const copy = async (token: string) => {
    await navigator.clipboard.writeText(`${window.location.origin}/invite/${token}`).catch(() => undefined);
    toast.push('Link copied', 'success');
  };

  return (
    <Dialog open={open} onClose={onClose} title={`Share “${projectName}”`} description="Invite teammates, assign roles and control link access." width="wide">
      <Tabs value={tab} onChange={setTab} options={[{ value: 'people', label: 'People', icon: 'users' }, { value: 'link', label: 'Link access', icon: 'share' }]} />

      {error ? <Callout tone="danger" icon="x">{error}</Callout> : null}

      {tab === 'people' ? (
        <>
          {canInvite ? (
            <div className="col" style={{ gap: 8 }}>
              <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
                <div className="grow">
                  <Field label="Find a NOVA Studio user" hint="Search by username, display name or email (if they allow discovery).">
                    <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ada, grace@example.com…" />
                  </Field>
                </div>
                <Field label="Role">
                  <Select value={inviteRole} onChange={(value) => setInviteRole(value as Role)} options={ROLE_OPTIONS.filter((role) => role.value !== 'admin' || detail?.project.role === 'owner')} />
                </Field>
              </div>
              {searching ? <div className="row small subtle"><span className="spinner" /> Searching…</div> : null}
              {results.length > 0 ? (
                <div className="col" style={{ gap: 2 }}>
                  {results.map((user) => {
                    const already = memberIds.has(user.id);
                    const pending = pendingIds.has(user.id);
                    return (
                      <div key={user.id} className="user-result">
                        <Avatar name={user.displayName} color={user.avatarColor} size="lg" />
                        <div className="info">
                          <div className="name">{user.displayName}</div>
                          <div className="handle">@{user.username}{user.bio ? ` · ${user.bio}` : ''}</div>
                        </div>
                        {already ? <span className="chip success">Collaborator</span>
                          : pending ? <span className="chip warning">Invited</span>
                            : <Button size="sm" variant="tonal" icon="plus" disabled={inviting === user.id} onClick={() => void invite(user)}>{inviting === user.id ? <span className="spinner" /> : null} Invite</Button>}
                      </div>
                    );
                  })}
                </div>
              ) : query.trim().length >= 2 && !searching ? <div className="small subtle" style={{ padding: '4px 2px' }}>No users found.</div> : null}
            </div>
          ) : <Callout tone="info" icon="lock">You do not have permission to invite collaborators. Ask a project admin or the owner.</Callout>}

          <div className="col" style={{ gap: 4 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="label">Collaborators</span>
              <span className="tiny subtle">{(detail?.members.length ?? 0) + 1} with access</span>
            </div>
            <div className="member-row">
              <Avatar name={detail?.project.ownerName ?? 'Owner'} color="#4c8dff" size="lg" />
              <div className="info">
                <div className="name">{detail?.project.ownerName ?? 'Owner'} <span className="chip primary">Owner</span></div>
                <div className="handle">Full control</div>
              </div>
            </div>
            {detail?.members.map((member) => (
              <div key={member.id} className="member-row">
                <Avatar name={member.displayName} color={member.avatarColor} size="lg" online={detail.presence.some((p) => p.userId === member.id)} />
                <div className="info">
                  <div className="name">{member.displayName}{detail.presence.some((p) => p.userId === member.id) ? <span className="badge-dot" /> : null}</div>
                  <div className="handle">@{member.username}</div>
                </div>
                {canManage && member.id !== me?.id ? (
                  <>
                    <select className="select role-select" value={member.role} onChange={(event) => void changeRole(member.id, event.target.value as Role)} aria-label="Role">
                      {ROLE_OPTIONS.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                    </select>
                    <IconButton icon="x" label="Remove collaborator" size="sm" onClick={() => void remove(member.id)} />
                  </>
                ) : <span className="chip">{member.role}</span>}
              </div>
            ))}
          </div>

          {(detail?.invitations.length ?? 0) > 0 ? (
            <div className="col" style={{ gap: 4 }}>
              <span className="label">Pending invitations</span>
              {detail!.invitations.map((invitation) => (
                <div key={invitation.id} className="member-row">
                  <Avatar name={invitation.invitee?.displayName ?? 'Invitee'} color={invitation.invitee?.avatarColor ?? '#2a3140'} size="lg" />
                  <div className="info">
                    <div className="name">{invitation.invitee?.displayName ?? 'Invitee'}</div>
                    <div className="handle">@{invitation.invitee?.username} · invited as {invitation.role}</div>
                  </div>
                  {canInvite ? <Button size="sm" variant="ghost" onClick={() => void cancelInvitation(invitation)}>Cancel</Button> : null}
                </div>
              ))}
            </div>
          ) : null}

          <Callout tone="info" icon="lock">
            Roles are enforced by the server on every request. Hiding a control in the UI never grants access.
            {' '}{ROLE_DESCRIPTION[inviteRole]}
          </Callout>
        </>
      ) : (
        <>
          <Callout tone="info" icon="share">
            Anyone signed in with a link can join with the role you choose. Revoke a link at any time.
          </Callout>
          {canManage ? (
            <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
              <div className="grow">
                <Field label="New link role">
                  <Select value={linkRole} onChange={(value) => setLinkRole(value as Role)} options={ROLE_OPTIONS.filter((role) => role.value !== 'admin')} />
                </Field>
              </div>
              <Button variant="primary" icon="plus" onClick={() => void createLink()}>Create link</Button>
            </div>
          ) : <Callout tone="warn" icon="lock">Only admins and the owner can manage link access.</Callout>}
          <div className="col" style={{ gap: 6 }}>
            {(detail?.shareLinks ?? []).map((link) => (
              <div key={link.id} className="invite-link">
                <Icon name="share" size={13} />
                <span>{window.location.origin}/invite/{link.token}</span>
                <span className="chip">{link.role}</span>
                <IconButton icon="copy" label="Copy link" size="sm" onClick={() => void copy(link.token)} />
                {canManage ? <IconButton icon="trash" label="Revoke link" size="sm" onClick={() => void revokeLink(link.id)} /> : null}
              </div>
            ))}
            {(detail?.shareLinks.length ?? 0) === 0 ? <div className="small subtle">No active links.</div> : null}
          </div>
        </>
      )}
    </Dialog>
  );
}
