import { useState } from 'react';
import { api, projectPath } from '../../shared/api';
import type { ProjectAccess } from '../../shared/api';
import type { Column, UserRef } from './api';
import { PersonField, TaskFields } from './fields';
import type { Action } from './useBoard';

export default function CreateTask({ column, users, project, action, onClose }: {
  column: Column;
  users: UserRef[];
  project: ProjectAccess;
  action: Action;
  onClose: () => void;
}) {
  const [values, setValues] = useState({ title: '', description: '', dueDate: '' });
  const [assigneeId, setAssigneeId] = useState('');
  const [reviewerId, setReviewerId] = useState('');
  const assign = project.permissions.includes('task.assign');
  const review = project.permissions.includes('task.assign_reviewer');

  return (
    <form className="tt-create tt-form" aria-label={`Add task to ${column.name}`} onSubmit={async (event) => {
      event.preventDefault();
      const title = values.title.trim();
      const description = values.description.trim();
      if (!title) return;
      if (await action.run(() => api(projectPath(project.id, '/tasks'), { method: 'POST', body: {
        title,
        columnId: column.id,
        ...(description && { description }),
        ...(values.dueDate && { dueDate: values.dueDate }),
        ...(assign && assigneeId && { assigneeId }),
        ...(review && reviewerId && { reviewerId }),
      } }))) onClose();
    }}>
      <fieldset disabled={action.busy}>
        <TaskFields values={values} onChange={setValues} />
        {assign && <PersonField label="Assignee" users={users} value={assigneeId} onChange={setAssigneeId} />}
        {review && <PersonField label="Reviewer" users={users} value={reviewerId} onChange={setReviewerId} />}
        <div className="tt-actions"><button type="submit" className="tt-primary" disabled={!values.title.trim()}>Create task</button><button type="button" onClick={onClose}>Cancel</button></div>
      </fieldset>
    </form>
  );
}
