import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { addMemberSchema, createRoleSchema, permissionKeys, projectMemberParamsSchema, updateMemberSchema, updateRoleSchema, userSearchSchema } from '@dreams/shared';
import { HttpError, forbidden, notFound, parse, requestId } from '../http.js';
import { effectivePermissions, inProject } from '../middleware/project.js';
import { roleRefSelect, userRefSelect } from '../middleware/session.js';

const memberSelect = { user: { select: userRefSelect }, role: { select: roleRefSelect } } as const;
const roleDetails = { ...roleRefSelect, description: true, permissions: { select: { key: true } },
  _count: { select: { memberships: true } } } satisfies Prisma.RoleSelect;

function roleView(role: Prisma.RoleGetPayload<{ select: typeof roleDetails }>) {
  const { _count, permissions, ...details } = role;
  return { ...details, permissions: effectivePermissions({ ...details, permissions }), userCount: _count.memberships };
}

async function getRole(tx: Prisma.TransactionClient, projectId: string, id: string) {
  const role = await tx.role.findUnique({ where: { id, projectId }, select: roleDetails });
  if (!role) notFound('Role');
  return role;
}

async function assignableRole(tx: Prisma.TransactionClient, projectId: string, roleId: string) {
  const role = await getRole(tx, projectId, roleId);
  if (role.systemKey === 'owner') forbidden('The Owner role cannot be assigned.');
}

async function mutableMember(tx: Prisma.TransactionClient, projectId: string, userId: string) {
  const where = { projectId_userId: { projectId, userId } };
  const member = await tx.membership.findUnique({ where, select: memberSelect });
  if (!member) notFound('Member');
  if (member.role.systemKey === 'owner') forbidden('The project owner cannot be removed or reassigned.');
  return where;
}

export const managementRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/member-candidates', (request) => inProject(db, request, 'owner', (tx, { projectId }) => {
    const { q } = parse(userSearchSchema, request.query);
    return tx.user.findMany({ where: { active: true, memberships: { none: { projectId } },
      name: { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' } },
      select: userRefSelect, take: 20, orderBy: [{ name: 'asc' }, { id: 'asc' }] });
  }));

  app.get('/members', (request) => inProject(db, request, 'owner', (tx, { projectId }) =>
    tx.membership.findMany({ where: { projectId }, select: memberSelect, orderBy: [{ user: { name: 'asc' } }, { userId: 'asc' }] })));

  app.post('/members', async (request, reply) => {
    const member = await inProject(db, request, 'owner', async (tx, { projectId }) => {
      const { userId, roleId } = parse(addMemberSchema, request.body);
      await assignableRole(tx, projectId, roleId);
      if (!await tx.user.count({ where: { id: userId, active: true } })) notFound('User');
      return tx.membership.create({ data: { projectId, userId, roleId }, select: memberSelect });
    });
    return reply.code(201).send(member);
  });

  app.patch('/members/:userId', (request) => inProject(db, request, 'owner', async (tx, { projectId }) => {
    const { userId } = parse(projectMemberParamsSchema, request.params);
    const { roleId } = parse(updateMemberSchema, request.body);
    const where = await mutableMember(tx, projectId, userId);
    await assignableRole(tx, projectId, roleId);
    return tx.membership.update({ where, data: { roleId }, select: memberSelect });
  }));

  app.delete('/members/:userId', async (request, reply) => {
    await inProject(db, request, 'owner', async (tx, { projectId }) => {
      const { userId } = parse(projectMemberParamsSchema, request.params);
      const where = await mutableMember(tx, projectId, userId);
      await tx.task.updateMany({ where: { projectId, assigneeId: userId }, data: { assigneeId: null } });
      await tx.task.updateMany({ where: { projectId, reviewerId: userId }, data: { reviewerId: null } });
      await tx.membership.delete({ where });
    });
    return reply.code(204).send();
  });

  app.get('/roles', (request) => inProject(db, request, 'owner', async (tx, { projectId }) => {
    const roles = await tx.role.findMany({ where: { projectId }, select: roleDetails, orderBy: { name: 'asc' } });
    return roles.map(roleView);
  }));

  app.post('/roles', async (request, reply) => {
    const created = await inProject(db, request, 'owner', async (tx, { projectId }) => {
      const { permissions, ...role } = parse(createRoleSchema, request.body);
      return tx.role.create({ data: { ...role, projectId,
        permissions: { create: [...new Set(permissions)].map((key) => ({ key })) } }, select: roleDetails });
    });
    return reply.code(201).send(roleView(created));
  });

  app.patch('/roles/:id', (request) => inProject(db, request, 'owner', async (tx, { projectId }) => {
    const id = requestId(request);
    const { permissions, ...changes } = parse(updateRoleSchema, request.body);
    const role = await getRole(tx, projectId, id);
    if (role.systemKey === 'owner') forbidden('The Owner role cannot be changed.');
    if (role.systemKey === 'member' && changes.name !== undefined && changes.name !== role.name) forbidden('The Member role cannot be renamed.');
    if (permissions !== undefined) {
      await tx.rolePermission.deleteMany({ where: { roleId: id, role: { projectId } } });
      await tx.rolePermission.createMany({ data: [...new Set(permissions)].map((key) => ({ roleId: id, key })) });
    }
    return roleView(await tx.role.update({ where: { id, projectId }, data: changes, select: roleDetails }));
  }));

  app.delete('/roles/:id', async (request, reply) => {
    await inProject(db, request, 'owner', async (tx, { projectId }) => {
      const id = requestId(request);
      const role = await getRole(tx, projectId, id);
      if (role.systemKey) forbidden('Built-in roles cannot be deleted.');
      if (role._count.memberships) throw new HttpError(409, 'ROLE_IN_USE', 'Reassign all members before deleting this role.');
      await tx.role.delete({ where: { id, projectId } });
    });
    return reply.code(204).send();
  });

  app.get('/permissions', (request) => inProject(db, request, 'owner', async () => [...permissionKeys]));
};
