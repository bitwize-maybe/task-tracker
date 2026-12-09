import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const [confirmation, target, ...extra] = process.argv.slice(2);
assert.ok(confirmation === '--disposable' && target && extra.length === 0,
  'Usage: node tests/walkthrough.mjs --disposable http://127.0.0.1:<port>/api');
const api = new URL(target);
assert.ok(['http:', 'https:'].includes(api.protocol) &&
  ['localhost', '127.0.0.1', '[::1]'].includes(api.hostname) &&
  ['/api', '/api/'].includes(api.pathname) &&
  !api.username && !api.password && !api.search && !api.hash,
  'Supply the /api URL of a disposable loopback instance (no credentials, query, or fragment).');
const adminPassword = process.env.DEMO_ADMIN_PASSWORD;
const memberPassword = process.env.DEMO_MEMBER_PASSWORD;
assert.ok(adminPassword && memberPassword, 'Set DEMO_ADMIN_PASSWORD and DEMO_MEMBER_PASSWORD for the seeded accounts.');

const unauthenticated = { status: 401, code: 'UNAUTHENTICATED' };
const rejectedLogin = { status: 401, code: 'INVALID_CREDENTIALS' };
const forbidden = { status: 403, code: 'FORBIDDEN' };
const invalidInput = { status: 400, code: 'INVALID_INPUT' };
const notFound = { status: 404, code: 'NOT_FOUND' };
const archived = { status: 409, code: 'TASK_ARCHIVED' };
const pathFor = (path, id) => `${path}/${encodeURIComponent(id)}`;
const filtered = (path, fields) => `${path}?${new URLSearchParams(fields)}`;
const ids = (records) => records.map(({ id }) => id);
const sorted = (values) => [...values].sort();

async function request(method, path, { cookie, body, status = 200, code } = {}) {
  const label = `${method} ${path.split('?')[0]}`;
  const headers = { Accept: 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${api.origin}/api${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, status, `${label}: expected HTTP ${status}, received ${response.status}`);
  const data = status === 204 ? undefined : await response.json();
  if (code) assert.equal(data?.error?.code, code, `${label}: expected ${code}`);
  return { data, headers: response.headers };
}

async function login(email, password) {
  const { data: session, headers } = await request('POST', '/auth/login', { body: { email, password } });
  const cookie = headers.getSetCookie().find((value) => value.startsWith('dreams_session='))?.split(';', 1)[0];
  assert.ok(cookie?.length > 'dreams_session='.length, 'Login must issue a session cookie');
  const call = async (method, path, options = {}) => (await request(method, path, { ...options, cookie })).data;
  assert.deepEqual(await call('GET', '/auth/me'), session);
  return { session, call };
}

async function logout({ call }) {
  await call('POST', '/auth/logout', { status: 204 });
  await call('GET', '/auth/me', unauthenticated);
}

async function assertAdminDenied(call, { userPath, rolePath, deniedUser, deniedRole }) {
  const routes = [
    ['GET', '/admin/users'],
    ['POST', '/admin/users', deniedUser],
    ['PATCH', userPath, { name: deniedUser.name }],
    ['POST', `${userPath}/reset-password`, { password: deniedUser.password }],
    ['GET', '/admin/roles'],
    ['POST', '/admin/roles', deniedRole],
    ['PATCH', rolePath, { description: 'Walkthrough role' }],
    ['DELETE', rolePath],
    ['GET', '/admin/permissions'],
  ];
  for (const [method, path, body] of routes) await call(method, path, { ...forbidden, body });
}

async function walkthrough() {
  await request('GET', '/tasks', unauthenticated);
  await request('GET', '/admin/users', unauthenticated);
  const admin = await login('admin@example.com', adminPassword);
  const seededMember = await login('member@example.com', memberPassword);
  const manage = admin.call;
  assert.equal(admin.session.role.systemKey, 'administrator');
  assert.equal(seededMember.session.role.systemKey, 'member');
  const roles = await manage('GET', '/admin/roles');
  const memberRole = roles.find(({ systemKey }) => systemKey === 'member');
  assert.ok(memberRole, 'The built-in Member role must exist');
  const permissions = await manage('GET', '/admin/permissions');
  assert.ok(permissions.includes('task.delete') && permissions.includes('comment.delete_any'));
  assert.deepEqual(sorted(admin.session.permissions), sorted(permissions));
  assert.deepEqual(sorted(seededMember.session.permissions),
    sorted(permissions.filter((key) => !['task.delete', 'comment.delete_any'].includes(key))));

  const run = randomUUID();
  const label = `Walkthrough ${run}`;
  const newUser = { name: label, email: `walkthrough-${run}@example.com`, password: randomUUID(), roleId: memberRole.id };
  const user = await manage('POST', '/admin/users', { body: newUser, status: 201 });
  assert.equal(user.role.id, memberRole.id);
  assert.equal(user.active, true);
  const userPath = pathFor('/admin/users', user.id);
  const lookup = (active, roleId) => filtered('/admin/users', { q: user.email, active, roleId });
  assert.deepEqual(ids(await manage('GET', lookup('true', memberRole.id))), [user.id]);

  const newRole = { name: label, description: 'Walkthrough role', permissions: ['task.read', 'task.create', 'task.update'] };
  const role = await manage('POST', '/admin/roles', { body: newRole, status: 201 });
  assert.equal(role.systemKey, null);
  const rolePath = pathFor('/admin/roles', role.id);
  const denialFixture = {
    userPath, rolePath,
    deniedUser: { ...newUser, name: `${label} denied`, email: `denied-${run}@example.com`, password: randomUUID() },
    deniedRole: { ...newRole, name: `${label} denied` },
  };
  for (const builtIn of [admin.session.role, memberRole]) {
    const path = pathFor('/admin/roles', builtIn.id);
    await manage('DELETE', path, forbidden);
    await manage('PATCH', path, { ...forbidden, body: { name: `${label} renamed` } });
  }

  let member = await login(user.email, newUser.password);
  assert.equal(member.session.user.id, user.id);
  assert.equal(member.session.role.systemKey, 'member');
  await assertAdminDenied(member.call, denialFixture);
  const directory = await member.call('GET', '/users');
  assert.deepEqual(directory.find(({ id }) => id === user.id), { id: user.id, name: user.name });
  const columns = await member.call('GET', '/columns');
  assert.ok(columns.length >= 2, 'The seeded board must have at least two columns');
  const [source, destination] = columns;
  const assigneeId = seededMember.session.user.id;
  const reviewerId = admin.session.user.id;
  const draft = { title: label, description: 'Original description', columnId: source.id, dueDate: '2099-12-01', assigneeId };
  const task = await member.call('POST', '/tasks', { body: draft, status: 201 });
  const taskPath = pathFor('/tasks', task.id);
  assert.equal(task.reporter.id, user.id);
  assert.equal(task.assignee.id, assigneeId);
  const details = { description: 'Updated description', dueDate: '2099-12-02' };
  await member.call('PATCH', taskPath, { body: details });
  assert.equal((await member.call('PATCH', `${taskPath}/assignee`, { body: { assigneeId: null } })).assignee, null);
  await member.call('PATCH', `${taskPath}/assignee`, { body: { assigneeId } });
  await member.call('PATCH', `${taskPath}/reviewer`, { body: { reviewerId } });
  const sibling = await member.call('POST', '/tasks', {
    body: { title: `${label} sibling`, columnId: destination.id }, status: 201,
  });
  const siblingPath = pathFor('/tasks', sibling.id);
  const moved = await member.call('PATCH', `${taskPath}/move`, { body: { columnId: destination.id, index: 0 } });
  assert.equal(moved.columnId, destination.id);
  assert.equal(moved.position, 0);
  await member.call('PATCH', `${taskPath}/move`, { ...notFound, body: { columnId: randomUUID(), index: 0 } });
  assert.deepEqual(await member.call('GET', taskPath), moved, 'A failed move must leave the task unchanged');

  const commentsPath = `${taskPath}/comments`;
  const comment = await member.call('POST', commentsPath, { body: { body: 'Member comment' }, status: 201 });
  assert.equal(comment.author.id, user.id);
  const commentPath = pathFor('/comments', comment.id);
  const edited = await member.call('PATCH', commentPath, { body: { body: 'Edited member comment' } });
  assert.equal(edited.body, 'Edited member comment');
  assert.ok(edited.editedAt);
  const other = await seededMember.call('POST', commentsPath, { body: { body: 'Other member comment' }, status: 201 });
  const otherPath = pathFor('/comments', other.id);
  await member.call('PATCH', otherPath, { ...forbidden, body: { body: 'Not the author' } });
  await member.call('DELETE', otherPath, forbidden);

  await logout(member);
  member = await login(user.email, newUser.password);
  const board = filtered('/tasks', { q: label });
  assert.deepEqual(ids(await member.call('GET', board)), [task.id, sibling.id]);
  assert.deepEqual(await member.call('GET', '/columns'), columns);
  const taskFilters = filtered('/tasks', { q: `#${task.number}`, assigneeId, reviewerId });
  assert.deepEqual(ids(await member.call('GET', taskFilters)), [task.id]);
  const persisted = await member.call('GET', taskPath);
  assert.equal(persisted.title, draft.title);
  assert.equal(persisted.description, details.description);
  assert.equal(persisted.dueDate, details.dueDate);
  assert.equal(persisted.assignee.id, assigneeId);
  assert.equal(persisted.reviewer.id, reviewerId);
  assert.equal(persisted.columnId, destination.id);
  assert.equal(persisted.position, 0);
  const comments = await member.call('GET', commentsPath);
  assert.equal(persisted.commentCount, 2);
  assert.equal(comments.length, 2);
  assert.deepEqual(comments.find(({ id }) => id === comment.id), edited);
  assert.deepEqual(comments.find(({ id }) => id === other.id), other);

  const archivedTask = await member.call('POST', `${taskPath}/archive`);
  assert.ok(archivedTask.archivedAt);
  assert.deepEqual(ids(await member.call('GET', board)), [sibling.id]);
  const archive = filtered('/tasks', { archive: 'archived', q: label });
  assert.deepEqual(await member.call('GET', archive), [archivedTask]);
  assert.equal(archivedTask.columnId, persisted.columnId);
  assert.equal(archivedTask.description, persisted.description);
  assert.deepEqual(await member.call('GET', commentsPath), comments);
  await member.call('PATCH', taskPath, { ...archived, body: details });
  await member.call('POST', commentsPath, { ...archived, body: { body: 'Archived task' } });
  await member.call('DELETE', taskPath, forbidden);
  const restored = await member.call('POST', `${taskPath}/restore`);
  assert.equal(restored.columnId, destination.id);
  assert.equal(restored.archivedAt, null);
  assert.deepEqual(await member.call('GET', archive), []);
  await member.call('DELETE', commentPath, { status: 204 });
  await manage('DELETE', otherPath, { status: 204 });
  assert.deepEqual(await member.call('GET', commentsPath), []);

  await manage('PATCH', userPath, { body: { roleId: role.id } });
  const restricted = await member.call('GET', '/auth/me');
  assert.equal(restricted.role.id, role.id, 'Role changes must apply to an already signed-in user');
  assert.deepEqual(sorted(restricted.permissions), sorted(newRole.permissions));
  const restrictedEdit = await member.call('PATCH', taskPath, { body: { description: 'Edited by a custom role' } });
  assert.equal(restrictedEdit.description, 'Edited by a custom role');
  await member.call('PATCH', `${taskPath}/assignee`, { ...forbidden, body: { assigneeId: null } });
  await member.call('PATCH', `${taskPath}/reviewer`, { ...forbidden, body: { reviewerId: null } });
  for (const fields of [{ assigneeId: null }, { reviewerId: null }]) {
    await member.call('POST', '/tasks', { ...forbidden, body: { title: label, columnId: source.id, ...fields } });
  }
  for (const body of [{ assigneeId: null }, { reviewerId: null }, { columnId: source.id }, { archivedAt: null }]) {
    await member.call('PATCH', taskPath, { ...invalidInput, body });
  }
  await manage('DELETE', rolePath, { status: 409, code: 'ROLE_IN_USE' });

  const fullRole = await manage('PATCH', rolePath, { body: { permissions } });
  assert.equal(fullRole.systemKey, null);
  assert.deepEqual(sorted(fullRole.permissions), sorted(permissions));
  const fullSession = await member.call('GET', '/auth/me');
  assert.equal(fullSession.role.systemKey, null);
  assert.deepEqual(sorted(fullSession.permissions), sorted(permissions));
  await assertAdminDenied(member.call, denialFixture);
  await member.call('DELETE', taskPath, { status: 409, code: 'TASK_NOT_ARCHIVED' });
  await member.call('POST', `${taskPath}/archive`);
  await member.call('DELETE', taskPath, { status: 204 });
  await manage('GET', taskPath, notFound);
  await manage('POST', `${siblingPath}/archive`);
  await manage('DELETE', siblingPath, { status: 204 });

  const resetPassword = randomUUID();
  await manage('POST', `${userPath}/reset-password`, { status: 204, body: { password: resetPassword } });
  await member.call('GET', '/auth/me', unauthenticated);
  await request('POST', '/auth/login', { ...rejectedLogin, body: { email: user.email, password: newUser.password } });
  member = await login(user.email, resetPassword);
  const inactive = await manage('PATCH', userPath, { body: { active: false, roleId: memberRole.id } });
  assert.equal(inactive.active, false);
  await member.call('GET', '/auth/me', unauthenticated);
  await request('POST', '/auth/login', { ...rejectedLogin, body: { email: user.email, password: resetPassword } });
  assert.ok(!ids(await seededMember.call('GET', '/users')).includes(user.id));
  assert.deepEqual(ids(await manage('GET', lookup('false', memberRole.id))), [user.id]);
  await manage('DELETE', rolePath, { status: 204 });
  assert.ok(!ids(await manage('GET', '/admin/roles')).includes(role.id));
  await logout(seededMember);
  await logout(admin);
  console.log('API walkthrough passed. The generated user remains deactivated.');
}

await walkthrough();
