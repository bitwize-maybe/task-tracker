export const permissionKeys = [
  'task.read',
  'task.create',
  'task.update',
  'task.move',
  'task.assign',
  'task.assign_reviewer',
  'task.archive',
  'task.restore',
  'task.delete',
  'comment.create',
  'comment.update_own',
  'comment.delete_own',
  'comment.delete_any',
] as const;

export type Permission = (typeof permissionKeys)[number];

export const memberPermissions = permissionKeys.filter(
  (key) => key !== 'task.delete' && key !== 'comment.delete_any',
);
