import React, { useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent } from 'react';
import { api, errorMessage, projectPath } from '../../shared/api';
import type { ProjectAccess } from '../../shared/api';
import Icon from '../../shared/Icon';
import { AdminEditor, AdminFeedback } from '../admin/admin';

export default function Projects({ projects, loading, error, reload, onOpen, onCreate }: {
  projects?: ProjectAccess[];
  loading: boolean;
  error?: string;
  reload: () => void;
  onOpen: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
  onCreate: (id?: string) => void;
}) {
  const [creating, setCreating] = useState(false);

  return <section className="dw-page dw-controls">
    <div className="dw-page-heading">
      <div><span className="dw-eyebrow">WORKSPACE</span><h1>Projects</h1><p>Open a project to see its board and tasks.</p></div>
      <button type="button" className="dw-button dw-primary" disabled={creating} onClick={() => setCreating(true)}><Icon name="plus" />New project</button>
    </div>
    <AdminFeedback error={error ?? ''} loading={loading} reload={reload} />
    {creating && <ProjectEditor onClose={() => setCreating(false)} onCreate={id => { setCreating(false); onCreate(id); }} />}
    {projects?.length === 0 && <div className="dw-panel"><p className="dw-empty">You don't belong to any projects yet. Create one, or ask a project owner to add your account.</p></div>}
    {!!projects?.length && <ul className="dw-project-list">
      {projects.map(project => {
        const href = projectPath(project.id, '/board');
        return <li key={project.id}>
          <a className="dw-project-card dw-panel" href={href} onClick={event => onOpen(event, href)}>
            <span className="dw-brand-mark"><Icon name="board" /></span>
            <span className="dw-project-card-name"><strong>{project.name}</strong><small>{project.role.name}</small></span>
            <Icon name="arrow" />
          </a>
        </li>;
      })}
    </ul>}
  </section>;
}

function ProjectEditor({ onClose, onCreate }: { onClose: () => void; onCreate: (id?: string) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim();
    if (!name) {
      setError('Enter a project name.');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError('');
    try {
      const created = await api<Pick<ProjectAccess, 'id'> | undefined>('/projects', { method: 'POST', body: { name }, signal: controller.signal });
      if (!controller.signal.aborted) onCreate(created?.id);
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessage(failure));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return <AdminEditor title="New project" caption="You'll be the owner and can add members after creating it." onClose={onClose} pending={pending}>
    <form onSubmit={submit}>
      {error && <div role="alert" className="dw-alert">{error}</div>}
      <fieldset disabled={pending} className="dw-stack">
        <label className="dw-field">Project name<input name="name" maxLength={100} required /></label>
        <div className="dw-form-actions"><button type="button" className="dw-button" onClick={onClose}>Cancel</button><button type="submit" className="dw-button dw-primary">{pending ? 'Creating...' : 'Create project'}</button></div>
      </fieldset>
    </form>
  </AdminEditor>;
}
