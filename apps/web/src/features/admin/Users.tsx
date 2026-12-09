import React, { useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../../shared/api';
import { AdminEditor, AdminFeedback, AdminHeader, getRoles, useAdminData } from './admin';
import type { AdminRole, AdminUser } from './admin';

type Editor = { kind: 'create' } | { kind: 'edit' | 'reset'; user: AdminUser };

async function getUsersAndRoles(signal: AbortSignal) {
  const [users, roles] = await Promise.all([api<AdminUser[]>('/admin/users', { signal }), getRoles(signal)]);
  return { users, roles };
}

export function AdminUsers({ onChange }: { onChange: () => Promise<void> }) {
  const { data, error, loading, reload } = useAdminData(getUsersAndRoles);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [role, setRole] = useState('all');
  const [editor, setEditor] = useState<Editor>();
  const [notice, setNotice] = useState('');
  const search = query.trim().toLowerCase();
  const users = data?.users.filter(user => (
    `${user.name} ${user.email}`.toLowerCase().includes(search)
    && (status === 'all' || user.active === (status === 'active'))
    && (role === 'all' || user.role.id === role)
  )) ?? [];
  const activeAdmins = data?.users.filter(user => user.active && user.role.systemKey === 'administrator').length;

  function open(next: Editor) {
    setNotice('');
    setEditor(next);
  }

  function saved(message: string) {
    setEditor(undefined);
    setNotice(message);
    reload();
    void onChange();
  }

  return <section className="dw-page dw-controls">
    <AdminHeader title="Users" description="Manage workspace accounts, roles, and sign-in access." action="New user" onAction={() => open({ kind: 'create' })} disabled={!data || !!editor} />
    <AdminFeedback error={error} notice={notice} loading={loading} reload={reload} />
    {editor && data && <UserEditor editor={editor} roles={data.roles} lastAdmin={activeAdmins === 1} onClose={() => setEditor(undefined)} onSave={saved} />}
    {data && <>
      <div className="dw-filters" aria-label="User filters">
        <input type="search" aria-label="Search users" placeholder="Search name or email" value={query} onChange={event => setQuery(event.target.value)} />
        <select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
        <select aria-label="Filter by role" value={role} onChange={event => setRole(event.target.value)}><option value="all">All roles</option>{data.roles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      </div>
      <div className="dw-panel dw-table-scroll">
        <table className="dw-table">
          <caption className="dw-sr-only">Workspace users</caption>
          <thead><tr><th scope="col">User</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
          <tbody>{users.map(user => <tr key={user.id}>
            <th scope="row"><strong>{user.name}</strong><small>{user.email}</small></th>
            <td>{user.role.name}</td>
            <td><span className={`dw-pill${user.active ? ' dw-pill-active' : ''}`}>{user.active ? 'Active' : 'Inactive'}</span></td>
            <td><div className="dw-row-actions"><button type="button" className="dw-button" aria-label={`Edit ${user.name}`} disabled={!!editor} onClick={() => open({ kind: 'edit', user })}>Edit</button><button type="button" className="dw-button" aria-label={`Reset password for ${user.name}`} disabled={!!editor} onClick={() => open({ kind: 'reset', user })}>Reset password</button></div></td>
          </tr>)}</tbody>
        </table>
        {users.length === 0 && <p className="dw-empty">{data.users.length ? 'No users match these filters.' : 'No users yet.'}</p>}
      </div>
    </>}
  </section>;
}

function UserEditor({ editor, roles, lastAdmin, onClose, onSave }: {
  editor: Editor; roles: AdminRole[]; lastAdmin: boolean; onClose: () => void; onSave: (message: string) => void;
}) {
  const user = editor.kind === 'create' ? undefined : editor.user;
  const protectedAccount = lastAdmin && !!user?.active && user.role.systemKey === 'administrator';
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') ?? '');
    setPending(true);
    setError('');
    try {
      if (editor.kind === 'reset') {
        await api(`/admin/users/${encodeURIComponent(editor.user.id)}/reset-password`, { method: 'POST', body: { password } });
        onSave('Password reset.');
      } else {
        const name = String(form.get('name') ?? '').trim();
        if (!name) {
          setError('Enter a name.');
          return;
        }
        const email = String(form.get('email')).trim().toLowerCase();
        const roleId = String(form.get('roleId') ?? '');
        if (user) {
          const changes: Partial<{ name: string; email: string; roleId: string; active: boolean }> = {};
          if (name !== user.name) changes.name = name;
          if (email !== user.email.toLowerCase()) changes.email = email;
          if (!protectedAccount) {
            if (roleId !== user.role.id) changes.roleId = roleId;
            const active = form.has('active');
            if (active !== user.active) changes.active = active;
          }
          if (Object.keys(changes).length === 0) {
            onClose();
            return;
          }
          await api(`/admin/users/${encodeURIComponent(user.id)}`, { method: 'PATCH', body: changes });
          onSave('User updated.');
        } else {
          await api('/admin/users', { method: 'POST', body: { name, email, roleId, password } });
          onSave('User created.');
        }
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return <AdminEditor title={editor.kind === 'create' ? 'New user' : editor.kind === 'edit' ? 'Edit user' : 'Reset password'} caption={editor.kind === 'reset' ? `Set a new password for ${editor.user.name}.` : undefined} onClose={onClose} pending={pending}>
    <form onSubmit={submit}>
      {error && <div role="alert" className="dw-alert">{error}</div>}
      <fieldset disabled={pending} className="dw-stack">
        {editor.kind !== 'reset' && <>
          <div className="dw-form-grid">
            <label className="dw-field">Name<input name="name" defaultValue={user?.name} autoComplete="off" required /></label>
            <label className="dw-field">Email<input name="email" type="email" defaultValue={user?.email} autoComplete="off" required /></label>
            <label className="dw-field">Role<select name="roleId" defaultValue={user?.role.id ?? roles.find(item => item.systemKey === 'member')?.id ?? ''} disabled={protectedAccount} required><option value="" disabled>Select a role</option>{roles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          </div>
          {editor.kind === 'edit' && <label className="dw-checkbox"><input type="checkbox" name="active" defaultChecked={editor.user.active} disabled={protectedAccount} />Active account</label>}
          {protectedAccount && <small className="dw-muted">The last active administrator cannot be deactivated or demoted.</small>}
        </>}
        {editor.kind !== 'edit' && <label className="dw-field">{editor.kind === 'reset' ? 'New password' : 'Initial password'}<input type="password" name="password" autoComplete="new-password" minLength={8} maxLength={128} required /><small className="dw-muted">Use at least 8 characters.</small></label>}
        <div className="dw-form-actions"><button type="button" className="dw-button" onClick={onClose}>Cancel</button><button type="submit" className="dw-button dw-primary">{pending ? 'Saving...' : editor.kind === 'create' ? 'Create user' : editor.kind === 'reset' ? 'Reset password' : 'Save changes'}</button></div>
      </fieldset>
    </form>
  </AdminEditor>;
}
