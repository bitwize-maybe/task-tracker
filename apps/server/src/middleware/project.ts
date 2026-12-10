import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import { permissionKeys, type Permission, type RoleRef } from '@dreams/shared';
import { serializable } from '../database/client.js';
import { forbidden, notFound } from '../http.js';
import { requireSession, roleRefSelect } from './session.js';

export const membershipSelect = {
  project: { select: { id: true, name: true } },
  role: { select: { ...roleRefSelect, permissions: { select: { key: true } } } },
} satisfies Prisma.MembershipSelect;

export function effectivePermissions(role: Pick<RoleRef, 'systemKey'> & { permissions: { key: string }[] }): Permission[] {
  if (role.systemKey === 'owner') return [...permissionKeys];
  const keys = new Set(role.permissions.map(({ key }) => key));
  return permissionKeys.filter((key) => keys.has(key));
}

export function projectView(membership: Prisma.MembershipGetPayload<{ select: typeof membershipSelect }>) {
  const { project, role } = membership;
  return { ...project, role: { id: role.id, name: role.name, systemKey: role.systemKey }, permissions: effectivePermissions(role) };
}

async function projectActor(tx: Prisma.TransactionClient, request: FastifyRequest) {
  const { user } = await requireSession(tx, request);
  const { projectId } = request.params as { projectId: string };
  const membership = await tx.membership.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } }, select: membershipSelect,
  });
  if (!membership) notFound('Project');
  const project = projectView(membership);
  return { projectId, project, user, permissions: project.permissions };
}

type ProjectActor = Awaited<ReturnType<typeof projectActor>>;
export function requirePermission(actor: ProjectActor, permission: Permission) {
  if (!actor.permissions.includes('task.read') || !actor.permissions.includes(permission)) forbidden();
}

export function inProject<T>(db: PrismaClient, request: FastifyRequest, access: Permission | 'owner' | 'member',
  work: (tx: Prisma.TransactionClient, actor: ProjectActor) => Promise<T>) {
  return serializable(db, async (tx) => {
    const actor = await projectActor(tx, request);
    if (access === 'owner') {
      if (actor.project.role.systemKey !== 'owner') forbidden('Project owner access is required.');
    } else if (access !== 'member') requirePermission(actor, access);
    return work(tx, actor);
  });
}
