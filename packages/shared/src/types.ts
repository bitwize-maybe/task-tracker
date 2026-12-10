import type { Permission } from './permissions.js';

export type SystemRoleKey = 'owner' | 'member' | null;
export type UserRef = { id: string; name: string };
export type RoleRef = { id: string; name: string; systemKey: SystemRoleKey };
export type Session = { user: UserRef & { email: string } };
export type Project = { id: string; name: string };
export type ProjectAccess = Project & { role: RoleRef; permissions: Permission[] };
export type ProjectMember = { user: UserRef; role: RoleRef };
export const defaultColumnNames = ['Backlog', 'To Do', 'In Progress', 'In Review', 'Done'] as const;
export type Column = { id: string; name: string; position: number };
export type Task = {
  id: string;
  number: number;
  title: string;
  description: string;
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
export type AdminUser = UserRef & { email: string; active: boolean; role: RoleRef };
export type Role = RoleRef & { description: string; permissions: Permission[]; userCount: number };
export type ApiError = { error: { code: string; message: string } };
