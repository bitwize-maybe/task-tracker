import React, { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage, projectPath } from '../../shared/api';
import { AdminEditor, AdminFeedback, AdminHeader, getRoles, useAdminData } from './admin';
import type { AdminRole } from './admin';

const permissionLabels: Record<string, string> = {
  'task.read': 'View tasks',
  'task.create': 'Create tasks',
  'task.update': 'Edit task details',
  'task.move': 'Move and reorder tasks',
  'task.assign': 'Manage assignees',
  'task.assign_reviewer': 'Manage reviewers',
  'task.archive': 'Archive tasks',
  'task.restore': 'Restore tasks',
  'task.delete': 'Permanently delete tasks',
  'comment.create': 'Add comments',
  'comment.update_own': 'Edit own comments',
  'comment.delete_own': 'Delete own comments',
  'comment.delete_any': 'Delete any comment',
};

type Editor = { kind: 'create' } | { kind: 'view' | 'edit' | 'delete'; role: AdminRole };

async function getRolesAndPermissions(projectId: string, signal: AbortSignal) {
  const [roles, permissions] = await Promise.all([getRoles(projectId, signal), api<string[]>(projectPath(projectId, '/permissions'), { signal })]);
  return { roles, permissions };
}

export function AdminRoles({ projectId, onChange }: { projectId: string; onChange: () => void }) {
  const load = useCallback((signal: AbortSignal) => getRolesAndPermissions(projectId, signal), [projectId]);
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
    onChange();
  }

  return <section className="dw-page dw-controls">
    <AdminHeader title="Roles" description="Choose what each role can do with tasks and comments." action="New role" onAction={() => open({ kind: 'create' })} disabled={!data || !!editor} />
    <AdminFeedback error={error} notice={notice} loading={loading} reload={reload} />
    {editor && data && <RoleEditor projectId={projectId} editor={editor} catalog={data.permissions} onClose={() => setEditor(undefined)} onSave={saved} />}
    {data && <div className="dw-panel dw-table-scroll">
      <table className="dw-table">
        <caption className="dw-sr-only">Project roles</caption>
        <thead><tr><th scope="col">Role</th><th scope="col">Members</th><th scope="col">Permissions</th><th scope="col">Actions</th></tr></thead>
        <tbody>{data.roles.map(role => <tr key={role.id}>
          <th scope="row"><div className="dw-role-name"><strong>{role.name}</strong><span className="dw-pill">{role.systemKey ? 'Built-in' : 'Custom'}</span></div><small>{role.description || 'No description'}</small></th>
          <td>{role.userCount}</td>
          <td>{role.systemKey === 'owner' ? 'All' : role.permissions.length}</td>
          <td><div className="dw-row-actions">
            {role.systemKey === 'owner' ? <button type="button" className="dw-button" aria-label={`View ${role.name}`} disabled={!!editor} onClick={() => open({ kind: 'view', role })}>View</button> : <button type="button" className="dw-button" aria-label={`Edit ${role.name}`} disabled={!!editor} onClick={() => open({ kind: 'edit', role })}>Edit</button>}
            {role.systemKey === null && role.userCount === 0 && <button type="button" className="dw-button" aria-label={`Delete ${role.name}`} disabled={!!editor} onClick={() => open({ kind: 'delete', role })}>Delete</button>}
          </div></td>
        </tr>)}</tbody>
      </table>
      {data.roles.length === 0 && <p className="dw-empty">No roles yet.</p>}
    </div>}
  </section>;
}

function RoleEditor({ projectId, editor, catalog, onClose, onSave }: {
  projectId: string; editor: Editor; catalog: string[]; onClose: () => void; onSave: (message: string) => void;
}) {
  const role = editor.kind === 'create' ? undefined : editor.role;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const readOnly = editor.kind === 'view';
  const deleting = editor.kind === 'delete';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || readOnly) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      if (editor.kind === 'delete') {
        await api(projectPath(projectId, `/roles/${encodeURIComponent(editor.role.id)}`), { method: 'DELETE' });
        onSave('Role deleted.');
        return;
      }
      const name = String(form.get('name') ?? '').trim();
      if (!name) {
        setError('Enter a role name.');
        return;
      }
      const description = String(form.get('description') ?? '').trim();
      const permissions = form.getAll('permissions').map(String);
      await api(projectPath(projectId, role ? `/roles/${encodeURIComponent(role.id)}` : '/roles'), { method: role ? 'PATCH' : 'POST', body: { name, description, permissions } });
      onSave(role ? 'Role updated.' : 'Role created.');
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return <AdminEditor title={deleting ? 'Delete role' : readOnly ? role!.name : role ? 'Edit role' : 'New role'} caption={readOnly ? 'The built-in Owner role has full access and cannot be changed.' : undefined} onClose={onClose} pending={pending}>
    <form onSubmit={submit}>
      {error && <div role="alert" className="dw-alert">{error}</div>}
      <fieldset disabled={pending} className="dw-stack">
        {deleting ? <p className="dw-muted">Delete <strong>{role!.name}</strong>? This cannot be undone.</p> : <>
          {!readOnly && <div className="dw-form-grid">
            <label className="dw-field">Name<input name="name" defaultValue={role?.name} readOnly={role?.systemKey === 'member'} maxLength={100} required /></label>
            <label className="dw-field">Description<input name="description" defaultValue={role?.description ?? ''} maxLength={1000} /></label>
          </div>}
          <div className="dw-permissions">{[['task.', 'Task permissions'], ['comment.', 'Comment permissions']].map(([prefix, title]) => {
            const group = catalog.filter(permission => permission.startsWith(prefix));
            return group.length > 0 && <fieldset className="dw-permission-group" key={prefix} disabled={readOnly}>
              <legend>{title}</legend>
              {group.map(permission => <label key={permission} className="dw-checkbox" title={permission}><input type="checkbox" name="permissions" value={permission} defaultChecked={readOnly || role?.permissions.includes(permission)} />{permissionLabels[permission] ?? permission}</label>)}
            </fieldset>;
          })}</div>
        </>}
        <div className="dw-form-actions"><button type="button" className="dw-button" onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</button>{!readOnly && <button type="submit" className={`dw-button ${deleting ? 'dw-danger' : 'dw-primary'}`}>{pending ? 'Saving...' : deleting ? 'Delete role' : role ? 'Save changes' : 'Create role'}</button>}</div>
      </fieldset>
    </form>
  </AdminEditor>;
}
