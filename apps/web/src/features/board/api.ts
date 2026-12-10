import { api, projectPath } from '../../shared/api';
import type { ProjectAccess, Session, UserRef } from '../../shared/api';

export type { UserRef };
export type BoardProps = { session: Session; project: ProjectAccess; mine?: boolean };

export type Column = { id: string; name: string; position: number };

export type Task = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  columnId: string;
  position: number;
  reporter: UserRef;
  assignee: UserRef | null;
  reviewer: UserRef | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  commentCount: number;
};

export type Comment = {
  id: string;
  taskId: string;
  author: UserRef;
  body: string;
  createdAt: string;
  editedAt: string | null;
};

export function taskPath(projectId: string, id: string) {
  return projectPath(projectId, `/tasks/${encodeURIComponent(id)}`);
}

export function moveTask(projectId: string, id: string, columnId: string, index?: number) {
  return api(`${taskPath(projectId, id)}/move`, { method: 'PATCH', body: { columnId, index } });
}
