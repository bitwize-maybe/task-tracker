import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import {
  createRoleSchema, createUserSchema, permissionKeys, resetPasswordSchema, updateRoleSchema, updateUserSchema,
  type Role,
} from '@dreams/shared';
import { z } from 'zod';
import { serializable } from '../database/client.js';
import { HttpError, forbidden, notFound, parse, requestId } from '../http.js';
import { effectivePermissions, requireAdministrator, roleRefSelect, userRefSelect } from '../middleware/session.js';
import { hashPassword } from './auth.js';

const adminUserSelect = {
  ...userRefSelect, email: true, active: true, role: { select: roleRefSelect },
} satisfies Prisma.UserSelect;

const roleDetails = {
  ...roleRefSelect, description: true, permissions: { select: { key: true } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleSelect;

const userFilters = z.object({
  q: z.string().trim().max(200).optional(),
  active: z.enum(['true', 'false']).optional(),
  roleId: z.string().min(1).max(64).optional(),
}).strict();

function roleView(role: Prisma.RoleGetPayload<{ select: typeof roleDetails }>): Role {
  const { _count, permissions, ...details } = role;
  return { ...details, permissions: effectivePermissions({ systemKey: role.systemKey, permissions }), userCount: _count.users };
}

async function checkRole(db: Prisma.TransactionClient, id: string) {
  const role = await db.role.findUnique({ where: { id }, select: roleRefSelect });
  if (!role) notFound('Role');
  return role;
}

async function revokeSessions(db: Prisma.TransactionClient, userId: string) {
  await db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export const adminRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.addHook('preHandler', async (request) => { await requireAdministrator(db, request); });

  app.get('/users', (request) => {
    const { q, active, roleId } = parse(userFilters, request.query);
    const search = q?.replace(/[\\%_]/g, '\\$&');
    return db.user.findMany({
      where: {
        roleId,
        active: active === undefined ? undefined : active === 'true',
        OR: search ? [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ] : undefined,
      },
      select: adminUserSelect,
      orderBy: [{ name: 'asc' }, { email: 'asc' }],
    });
  });

  app.post('/users', async (request, reply) => {
    const { password, ...user } = parse(createUserSchema, request.body);
    const passwordHash = await hashPassword(password);
    const created = await serializable(db, async (tx) => {
      await requireAdministrator(tx, request);
      await checkRole(tx, user.roleId);
      return tx.user.create({ data: { ...user, passwordHash }, select: adminUserSelect });
    });
    return reply.code(201).send(created);
  });

  app.patch('/users/:id', async (request) => {
    const id = requestId(request);
    const { password, ...changes } = parse(updateUserSchema, request.body);
    const passwordHash = password === undefined ? undefined : await hashPassword(password);
    return serializable(db, async (tx) => {
      await requireAdministrator(tx, request);
      const current = await tx.user.findUnique({ where: { id }, select: adminUserSelect });
      if (!current) notFound('User');
      const role = changes.roleId === undefined ? current.role : await checkRole(tx, changes.roleId);
      if (current.active && current.role.systemKey === 'administrator' &&
          (changes.active === false || role.systemKey !== 'administrator')) {
        const other = await tx.user.count({ where: { id: { not: id }, active: true, role: { systemKey: 'administrator' } } });
        if (other === 0) throw new HttpError(409, 'LAST_ADMINISTRATOR', 'Keep at least one active administrator.');
      }
      const updated = await tx.user.update({ where: { id }, data: { ...changes, passwordHash }, select: adminUserSelect });
      if (changes.active === false || passwordHash !== undefined) await revokeSessions(tx, id);
      return updated;
    });
  });

  app.post('/users/:id/reset-password', async (request, reply) => {
    const id = requestId(request);
    const { password } = parse(resetPasswordSchema, request.body);
    const passwordHash = await hashPassword(password);
    await serializable(db, async (tx) => {
      await requireAdministrator(tx, request);
      await tx.user.update({ where: { id }, data: { passwordHash } });
      await revokeSessions(tx, id);
    });
    return reply.code(204).send();
  });

  app.get('/roles', async () => {
    const roles = await db.role.findMany({ select: roleDetails, orderBy: { name: 'asc' } });
    return roles.map(roleView);
  });

  app.post('/roles', async (request, reply) => {
    const { permissions, ...role } = parse(createRoleSchema, request.body);
    const created = await serializable(db, async (tx) => {
      await requireAdministrator(tx, request);
      return tx.role.create({ data: {
        ...role,
        permissions: { create: [...new Set(permissions)].map((key) => ({ key })) },
      }, select: roleDetails });
    });
    return reply.code(201).send(roleView(created));
  });

  app.patch('/roles/:id', async (request) => {
    const id = requestId(request);
    const { permissions, ...changes } = parse(updateRoleSchema, request.body);
    const updated = await serializable(db, async (tx) => {
      await requireAdministrator(tx, request);
      const current = await checkRole(tx, id);
      if (current.systemKey === 'administrator') forbidden('The Administrator role cannot be changed.');
      if (current.systemKey === 'member' && changes.name !== undefined && changes.name !== current.name) {
        forbidden('The Member role cannot be renamed.');
      }
      if (permissions !== undefined) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        await tx.rolePermission.createMany({ data: [...new Set(permissions)].map((key) => ({ roleId: id, key })) });
      }
      return tx.role.update({ where: { id }, data: changes, select: roleDetails });
    });
    return roleView(updated);
  });

  app.delete('/roles/:id', async (request, reply) => {
    const id = requestId(request);
    await serializable(db, async (tx) => {
      await requireAdministrator(tx, request);
      const role = await tx.role.findUnique({ where: { id }, select: roleDetails });
      if (!role) notFound('Role');
      if (role.systemKey) forbidden('Built-in roles cannot be deleted.');
      if (role._count.users > 0) throw new HttpError(409, 'ROLE_IN_USE', 'Reassign all users before deleting this role.');
      await tx.role.delete({ where: { id } });
    });
    return reply.code(204).send();
  });

  app.get('/permissions', async () => [...permissionKeys]);
};
