import React, { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage, projectPath } from '../../shared/api';
import type { RoleSummary, UserRef } from '../../shared/api';
import { AdminEditor, AdminFeedback, AdminHeader, getRoles, useAdminData } from './admin';

type ProjectMember = { user: UserRef; role: RoleSummary };
type Editor = { kind: 'add' } | { kind: 'edit' | 'remove'; member: ProjectMember };

export function ProjectMembers({ projectId }: { projectId: string }) {
  const load = useCallback(async (signal: AbortSignal) => {
    const [members, roles] = await Promise.all([
      api<ProjectMember[]>(projectPath(projectId, '/members'), { signal }),
      getRoles(projectId, signal),
    ]);
    return { members, roles: roles.filter(role => role.systemKey !== 'owner') };
  }, [projectId]);
  const { data, error, loading, reload } = useAdminData(load);
  const [editor, setEditor] = useState<Editor>();
  const [notice, setNotice] = useState('');

  function open(next: Editor) {
    setNotice('');
    setEditor(next);
  }

  function saved(message: string) {
    setEditor(undefined);
    setNotice(message);
    reload();
  }

  return <section className="dw-page dw-controls">
    <AdminHeader title="Members" description="Add existing accounts and manage their roles in this project." action="Add member" onAction={() => open({ kind: 'add' })} disabled={!data || loading || !!editor} />
    <AdminFeedback error={error} notice={notice} loading={loading} reload={reload} />
    {editor && data && <MemberEditor projectId={projectId} editor={editor} roles={data.roles} onClose={() => setEditor(undefined)} onSave={saved} />}
    {data && <div className="dw-panel dw-table-scroll">
      <table className="dw-table">
        <caption className="dw-sr-only">Project members</caption>
        <thead><tr><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Actions</th></tr></thead>
        <tbody>{data.members.map(member => <tr key={member.user.id}>
          <th scope="row"><strong>{member.user.name}</strong></th>
          <td>{member.role.name}</td>
          <td>{member.role.systemKey !== 'owner' && <div className="dw-row-actions">
            <button type="button" className="dw-button" aria-label={`Edit role for ${member.user.name}`} disabled={loading || !!editor} onClick={() => open({ kind: 'edit', member })}>Edit role</button>
            <button type="button" className="dw-button" aria-label={`Remove ${member.user.name}`} disabled={loading || !!editor} onClick={() => open({ kind: 'remove', member })}>Remove</button>
          </div>}</td>
        </tr>)}</tbody>
      </table>
      {data.members.length === 0 && <p className="dw-empty">No members yet.</p>}
    </div>}
  </section>;
}

function MemberEditor({ projectId, editor, roles, onClose, onSave }: {
  projectId: string; editor: Editor; roles: RoleSummary[]; onClose: () => void; onSave: (message: string) => void;
}) {
  const member = editor.kind === 'add' ? undefined : editor.member;
  const removing = editor.kind === 'remove';
  const [userId, setUserId] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (!member && !userId)) return;
    const roleId = String(new FormData(event.currentTarget).get('roleId') ?? '');
    const path = projectPath(projectId, member ? `/members/${encodeURIComponent(member.user.id)}` : '/members');
    setPending(true);
    setError('');
    try {
      if (removing) await api(path, { method: 'DELETE' });
      else if (member) await api(path, { method: 'PATCH', body: { roleId } });
      else await api(path, { method: 'POST', body: { userId, roleId } });
      onSave(removing ? 'Member removed.' : member ? 'Member role updated.' : 'Member added.');
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return <AdminEditor title={removing ? 'Remove member' : member ? 'Edit member role' : 'Add member'} onClose={onClose} pending={pending}>
    <form onSubmit={submit}>
      {error && <div role="alert" className="dw-alert">{error}</div>}
      <fieldset disabled={pending} className="dw-stack">
        {removing ? <p>Remove <strong>{member!.user.name}</strong> from this project? They will lose access to the project.</p> : <>
          {member ? <p>Change the role for <strong>{member.user.name}</strong>.</p> : <CandidatePicker projectId={projectId} userId={userId} onSelect={setUserId} />}
          <label className="dw-field">Role<select name="roleId" defaultValue={member?.role.id ?? roles.find(role => role.systemKey === 'member')?.id ?? ''} required>
            <option value="" disabled>Select a role</option>{roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select></label>
        </>}
        <div className="dw-form-actions">
          <button type="button" className="dw-button" onClick={onClose}>Cancel</button>
          <button type="submit" className={`dw-button ${removing ? 'dw-danger' : 'dw-primary'}`} disabled={!member && !userId}>{pending ? 'Saving...' : removing ? 'Remove member' : member ? 'Save changes' : 'Add member'}</button>
        </div>
      </fieldset>
    </form>
  </AdminEditor>;
}

function CandidatePicker({ projectId, userId, onSelect }: { projectId: string; userId: string; onSelect: (id: string) => void }) {
  const [input, setInput] = useState('');
  const query = input.trim();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ query: string; revision: number; candidates?: UserRef[]; error?: string }>();
  const current = result?.query === query && result.revision === revision ? result : undefined;

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({ q: query });
      try {
        const candidates = await api<UserRef[]>(projectPath(projectId, `/member-candidates?${params}`), { signal: controller.signal });
        if (!controller.signal.aborted) setResult({ query, revision, candidates });
      } catch (failure) {
        if (!controller.signal.aborted) setResult({ query, revision, error: errorMessage(failure) });
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [projectId, query, revision]);

  return <div className="dw-stack">
    <label className="dw-field">Find an account<input type="search" value={input} placeholder="Search by name" onChange={event => {
      if (event.target.value.trim() !== query) { onSelect(''); setRevision(value => value + 1); }
      setInput(event.target.value);
    }} /></label>
    {query && !current && <small className="dw-muted" role="status">Searching accounts...</small>}
    {current?.error && <div role="alert" className="dw-alert dw-feedback">{current.error}<button type="button" className="dw-link-button" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
    {current?.candidates?.length === 0 && <small className="dw-muted" role="status">No matching accounts are available to add.</small>}
    {!!current?.candidates?.length && <label className="dw-field">Account<select value={userId} onChange={event => onSelect(event.target.value)} required>
      <option value="" disabled>Select an account</option>{current.candidates.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
    </select></label>}
  </div>;
}
