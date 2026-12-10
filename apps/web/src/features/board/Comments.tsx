import { useState } from 'react';
import { api, projectPath } from '../../shared/api';
import type { ProjectAccess, Session } from '../../shared/api';
import { taskPath } from './api';
import type { Comment } from './api';
import { timestamp } from './fields';
import { useResource } from './useBoard';
import type { Action } from './useBoard';

export default function Comments({ taskId, session, project, readOnly, action, revision, onRetry }: {
  taskId: string;
  session: Session;
  project: ProjectAccess;
  readOnly: boolean;
  action: Action;
  revision: number;
  onRetry: () => void;
}) {
  const path = `${taskPath(project.id, taskId)}/comments`;
  const result = useResource<Comment[]>(path, revision);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const can = (permission: string) => !readOnly && project.permissions.includes(permission);

  return (
    <section className="tt-comments">
      <h3>Discussion</h3>
      {result.loading && !result.data && <p role="status">Loading comments...</p>}
      {result.error && <p role="alert">{result.error} <button type="button" onClick={onRetry}>Retry</button></p>}
      {result.data?.length === 0 && <p className="tt-muted">No comments yet.</p>}
      {result.data?.map((comment) => {
        const own = comment.author.id === session.user.id;
        const canEdit = own && can('comment.update_own');
        const canDelete = can('comment.delete_any') || (own && can('comment.delete_own'));
        const commentPath = projectPath(project.id, `/comments/${encodeURIComponent(comment.id)}`);
        return (
          <article className="tt-comment" key={comment.id}>
            <header><strong>{comment.author.name}</strong> <time dateTime={comment.createdAt}>{timestamp(comment.createdAt)}</time>{comment.editedAt && <span> (edited)</span>}</header>
            {canEdit && editing?.id === comment.id ? (
              <form className="tt-form" onSubmit={async (event) => {
                event.preventDefault();
                const body = editing.body.trim();
                if (body && await action.run(() => api(commentPath, { method: 'PATCH', body: { body } }))) setEditing(null);
              }}>
                <label className="tt-field"><span>Edit comment</span><textarea rows={3} required disabled={action.busy} value={editing.body} onChange={(event) => setEditing({ id: comment.id, body: event.target.value })} /></label>
                <div className="tt-actions">
                  <button type="submit" disabled={action.busy || !editing.body.trim()}>Save comment</button>
                  <button type="button" disabled={action.busy} onClick={() => setEditing(null)}>Cancel</button>
                </div>
              </form>
            ) : (
              <>
                <p className="tt-prose">{comment.body}</p>
                {(canEdit || canDelete) && <div className="tt-actions">
                  {canEdit && <button type="button" disabled={action.busy} onClick={() => setEditing({ id: comment.id, body: comment.body })}>Edit</button>}
                  {canDelete && <button type="button" disabled={action.busy} onClick={() => {
                    if (window.confirm('Delete this comment?')) void action.run(() => api(commentPath, { method: 'DELETE' }));
                  }}>Delete</button>}
                </div>}
              </>
            )}
          </article>
        );
      })}
      {can('comment.create') && (
        <form className="tt-form" onSubmit={async (event) => {
          event.preventDefault();
          const body = draft.trim();
          if (body && await action.run(() => api(path, { method: 'POST', body: { body } }))) setDraft('');
        }}>
          <label className="tt-field"><span>New comment</span><textarea rows={3} required disabled={action.busy} value={draft} onChange={(event) => setDraft(event.target.value)} /></label>
          <div className="tt-actions"><button type="submit" className="tt-primary" disabled={action.busy || !draft.trim()}>Post comment</button></div>
        </form>
      )}
    </section>
  );
}
