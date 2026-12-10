import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../../shared/api';
import type { ProjectAccess, Session } from '../../shared/api';
import { moveTask, taskPath } from './api';
import type { Column, Task, UserRef } from './api';
import Comments from './Comments';
import { AssignmentField, calendarDate, isOverdue, TaskFields, timestamp } from './fields';
import { useAction, useResource } from './useBoard';

type TaskDetails = { title: string; description: string; dueDate: string };

export default function TaskDrawer({ id, session, project, archived, columns, users, onClose, onChange }: {
  id: string;
  session: Session;
  project: ProjectAccess;
  archived: boolean;
  columns: Column[];
  users: UserRef[];
  onClose: () => void;
  onChange: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [revision, setRevision] = useState(0);
  const [edit, setEdit] = useState<{ initial: TaskDetails; draft: TaskDetails } | null>(null);
  const path = taskPath(project.id, id);
  const result = useResource<Task>(path, revision);
  const action = useAction(() => { setRevision((value) => value + 1); onChange(); });
  const task = result.data;
  const readOnly = archived || Boolean(task?.archivedAt);
  const can = (permission: string) => !readOnly && project.permissions.includes(permission);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog ref={dialog} className="tt-surface tt-drawer" aria-labelledby={heading} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="tt-drawer-header">
        <p id={heading}>{task ? `Task #${task.number}` : 'Task details'}{readOnly && ' / Archive'}</p>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <div className="tt-drawer-body">
        {result.loading && !task && <p role="status">Loading task...</p>}
        {result.error && <p role="alert">{result.error} <button type="button" onClick={() => setRevision((value) => value + 1)}>Retry</button></p>}
        {task && (
          <>
            <h2>{task.title}</h2>
            {action.error && <p className="tt-error" role="alert">{action.error}</p>}
            {edit && can('task.update') ? (
              <form className="tt-form" onSubmit={async (event) => {
                event.preventDefault();
                const { draft, initial } = edit;
                const title = draft.title.trim();
                if (!title) return;
                const description = draft.description.trim();
                const body = {
                  ...(title !== initial.title.trim() && { title }),
                  ...(description !== initial.description.trim() && { description }),
                  ...(draft.dueDate !== initial.dueDate && { dueDate: draft.dueDate || null }),
                };
                if (!Object.keys(body).length) {
                  action.clearError();
                  setEdit(null);
                  return;
                }
                if (await action.run(() => api(path, { method: 'PATCH', body }))) setEdit(null);
              }}>
                <fieldset disabled={action.busy}>
                  <TaskFields values={edit.draft} onChange={(draft) => setEdit({ initial: edit.initial, draft })} />
                  <div className="tt-actions"><button type="submit" className="tt-primary" disabled={!edit.draft.title.trim()}>Save details</button><button type="button" onClick={() => { action.clearError(); setEdit(null); }}>Cancel</button></div>
                </fieldset>
              </form>
            ) : (
              <>
                <p className="tt-prose">{task.description || 'No description provided.'}</p>
                {can('task.update') && <button type="button" disabled={action.busy} onClick={() => {
                  const initial = { title: task.title, description: task.description ?? '', dueDate: task.dueDate?.slice(0, 10) ?? '' };
                  setEdit({ initial, draft: initial });
                }}>Edit details</button>}
              </>
            )}
            <dl className="tt-metadata">
              <div><dt>Column</dt><dd>{columns.find((column) => column.id === task.columnId)?.name ?? 'Unknown column'}</dd></div>
              <div><dt>Due date</dt><dd className={!readOnly && task.dueDate && isOverdue(task.dueDate) ? 'tt-overdue' : undefined}>{task.dueDate ? `${!readOnly && isOverdue(task.dueDate) ? 'Overdue: ' : ''}${calendarDate(task.dueDate)}` : 'None'}</dd></div>
              <div><dt>Assignee</dt><dd>{task.assignee?.name ?? 'Unassigned'}</dd></div>
              <div><dt>Reviewer</dt><dd>{task.reviewer?.name ?? 'None'}</dd></div>
              <div><dt>Reporter</dt><dd>{task.reporter.name}</dd></div>
              <div><dt>Created</dt><dd>{timestamp(task.createdAt)}</dd></div>
              <div><dt>Updated</dt><dd>{timestamp(task.updatedAt)}</dd></div>
              {task.archivedAt && <div><dt>Archived</dt><dd>{timestamp(task.archivedAt)}</dd></div>}
            </dl>
            {(can('task.assign') || can('task.assign_reviewer') || can('task.move')) && (
              <div className="tt-drawer-controls">
                {can('task.assign') && <AssignmentField key={`assignee-${task.assignee?.id ?? 'none'}`} label="Assignee" users={users} current={task.assignee} busy={action.busy || result.loading} onSave={(assigneeId) => action.run(() => api(`${path}/assignee`, { method: 'PATCH', body: { assigneeId } }))} />}
                {can('task.assign_reviewer') && <AssignmentField key={`reviewer-${task.reviewer?.id ?? 'none'}`} label="Reviewer" users={users} current={task.reviewer} busy={action.busy || result.loading} onSave={(reviewerId) => action.run(() => api(`${path}/reviewer`, { method: 'PATCH', body: { reviewerId } }))} />}
                {can('task.move') && columns.length > 1 && (
                  <label className="tt-field">
                    <span>Move to column</span>
                    <select value={task.columnId} disabled={action.busy || result.loading} onChange={(event) => { const columnId = event.target.value; void action.run(() => moveTask(project.id, id, columnId)); }}>
                      {columns.map((column) => <option key={column.id} value={column.id}>{column.name}</option>)}
                    </select>
                  </label>
                )}
              </div>
            )}
            {can('task.archive') && <button type="button" disabled={action.busy} onClick={async () => {
              if (await action.run(() => api(`${path}/archive`, { method: 'POST' }))) onClose();
            }}>Archive task</button>}
            {readOnly && task.archivedAt && project.permissions.includes('task.restore') && <button type="button" className="tt-primary" disabled={action.busy} onClick={async () => {
              if (await action.run(() => api(`${path}/restore`, { method: 'POST' }))) onClose();
            }}>Restore task</button>}
            <Comments taskId={id} session={session} project={project} readOnly={readOnly} action={action} revision={revision} onRetry={() => setRevision((value) => value + 1)} />
          </>
        )}
      </div>
    </dialog>
  );
}
