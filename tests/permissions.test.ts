import { describe, expect, it } from 'vitest';
import { memberPermissions, permissionKeys, type Permission, type Session } from '../packages/shared/src/index.js';
import { effectivePermissions, requirePermission } from '../apps/server/src/middleware/session.js';

function session(permissions: Permission[]): Session {
  return {
    user: { id: 'user', name: 'User', email: 'user@example.com' },
    role: { id: 'role', name: 'Role', systemKey: null },
    permissions,
  };
}

describe('permission defaults', () => {
  it('grants members all planned defaults but not permanent deletion or deleting others comments', () => {
    expect(memberPermissions).toEqual(permissionKeys.filter((key) => key !== 'task.delete' && key !== 'comment.delete_any'));
    expect(memberPermissions).toContain('task.read');
  });

  it('grants administrators every permission regardless of stored entries', () => {
    expect(effectivePermissions({ systemKey: 'administrator', permissions: [] })).toEqual([...permissionKeys]);
  });

  it('ignores unknown stored keys for custom roles', () => {
    expect(effectivePermissions({ systemKey: null, permissions: [{ key: 'task.read' }, { key: 'admin.access' }] }))
      .toEqual(['task.read']);
  });
});

describe('task and comment permission gate', () => {
  it.each(permissionKeys.filter((key) => key !== 'task.read'))('rejects %s without task.read', (operation) => {
    expect(() => requirePermission(session([operation]), operation)).toThrow('You do not have permission');
  });

  it.each(permissionKeys.filter((key) => key !== 'task.read'))('allows %s with task.read', (operation) => {
    expect(() => requirePermission(session(['task.read', operation]), operation)).not.toThrow();
  });

  it('rejects an operation when only task.read is granted', () => {
    expect(() => requirePermission(session(['task.read']), 'task.update')).toThrow('You do not have permission');
  });

  it('requires every permission in a combined check', () => {
    expect(() => requirePermission(session(['task.read', 'task.create']), 'task.create', 'task.assign')).toThrow();
  });

  it('requires task.read for read-only access', () => {
    expect(() => requirePermission(session([]), 'task.read')).toThrow();
    expect(() => requirePermission(session(['task.read']), 'task.read')).not.toThrow();
  });
});
