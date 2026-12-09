import { describe, expect, it } from 'vitest';
import {
  assigneeSchema, commentSchema, createRoleSchema, createTaskSchema, createUserSchema,
  loginSchema, moveTaskSchema, reviewerSchema, taskFilterSchema, updateRoleSchema, updateTaskSchema,
} from '../packages/shared/src/index.js';

describe('shared request schemas', () => {
  it('normalizes login email and rejects missing passwords', () => {
    expect(loginSchema.parse({ email: '  Member@Example.com ', password: 'password' }).email).toBe('member@example.com');
    expect(loginSchema.safeParse({ email: 'member@example.com', password: '' }).success).toBe(false);
  });

  it('accepts supported task creation fields and validates calendar dates', () => {
    expect(createTaskSchema.safeParse({ title: 'Task', columnId: 'column', dueDate: '2024-02-29', assigneeId: null }).success).toBe(true);
    expect(createTaskSchema.safeParse({ title: 'Task', columnId: 'column', dueDate: '2023-02-29' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: ' ', columnId: 'column' }).success).toBe(false);
  });

  it('rejects task updates that try to bypass field-specific routes', () => {
    for (const field of ['columnId', 'position', 'assigneeId', 'reviewerId', 'archivedAt']) {
      expect(updateTaskSchema.safeParse({ title: 'Task', [field]: 'other' }).success).toBe(false);
    }
  });

  it('validates movement, nullable assignments and comments', () => {
    expect(moveTaskSchema.safeParse({ columnId: 'column', index: 0 }).success).toBe(true);
    expect(moveTaskSchema.safeParse({ columnId: 'column', index: -1 }).success).toBe(false);
    expect(assigneeSchema.safeParse({ assigneeId: null }).success).toBe(true);
    expect(reviewerSchema.safeParse({ reviewerId: null }).success).toBe(true);
    expect(commentSchema.safeParse({ body: '  ' }).success).toBe(false);
    expect(commentSchema.parse({ body: '  comment  ' }).body).toBe('comment');
  });

  it('defaults the archive filter and rejects unknown filters', () => {
    expect(taskFilterSchema.parse({})).toEqual({ archive: 'active' });
    expect(taskFilterSchema.safeParse({ archive: 'archived', assigneeId: 'user' }).success).toBe(true);
    expect(taskFilterSchema.safeParse({ archive: 'all' }).success).toBe(false);
    expect(taskFilterSchema.safeParse({ reporterId: 'user' }).success).toBe(false);
  });

  it('validates account data and normalizes email', () => {
    const user = createUserSchema.parse({ name: ' Member ', email: 'MEMBER@example.com', password: 'password', roleId: 'member' });
    expect(user).toMatchObject({ name: 'Member', email: 'member@example.com', active: true });
    expect(createUserSchema.safeParse({ name: 'Member', email: 'member@example.com', password: 'short', roleId: 'member' }).success).toBe(false);
  });

  it('rejects unknown permissions and protected role identifiers', () => {
    expect(createRoleSchema.safeParse({ name: 'Editor', permissions: ['task.read', 'task.update'] }).success).toBe(true);
    expect(createRoleSchema.safeParse({ name: 'Editor', permissions: ['admin.access'] }).success).toBe(false);
    expect(createRoleSchema.safeParse({ name: 'Editor', permissions: [], systemKey: 'administrator' }).success).toBe(false);
    expect(updateRoleSchema.safeParse({ systemKey: 'administrator' }).success).toBe(false);
  });
});
