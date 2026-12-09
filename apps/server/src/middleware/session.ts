import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import { permissionKeys, type Permission, type Session, type RoleRef } from '@dreams/shared';
import { forbidden, HttpError } from '../http.js';

export const sessionCookie = 'dreams_session';
export const sessionSeconds = 7 * 24 * 60 * 60;
export const roleRefSelect = { id: true, name: true, systemKey: true } as const;
export const userRefSelect = { id: true, name: true } as const;
export const actorSelect = {
  id: true,
  name: true,
  email: true,
  role: { select: { ...roleRefSelect, permissions: { select: { key: true } } } },
} satisfies Prisma.UserSelect;

export function effectivePermissions(role: Pick<RoleRef, 'systemKey'> & { permissions: { key: string }[] }): Permission[] {
  if (role.systemKey === 'administrator') return [...permissionKeys];
  const granted = new Set(role.permissions.map(({ key }) => key));
  return permissionKeys.filter((key) => granted.has(key));
}

export function sessionFor(actor: Prisma.UserGetPayload<{ select: typeof actorSelect }>): Session {
  const { id, name, email, role: { permissions, ...role } } = actor;
  return { user: { id, name, email }, role, permissions: effectivePermissions({ ...role, permissions }) };
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function requestTokenHash(request: FastifyRequest) {
  const token = request.cookies[sessionCookie];
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? hashToken(token) : undefined;
}

export async function requireSession(db: Prisma.TransactionClient, request: FastifyRequest): Promise<Session> {
  const tokenHash = requestTokenHash(request);
  const session = tokenHash ? await db.session.findUnique({
    where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() }, user: { active: true } },
    select: { user: { select: actorSelect } },
  }) : null;
  if (!session) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  return sessionFor(session.user);
}

export function requirePermission(session: Session, ...permissions: Permission[]) {
  if (!session.permissions.includes('task.read') || !permissions.every((permission) => session.permissions.includes(permission))) forbidden();
}

export async function requireAdministrator(db: Prisma.TransactionClient, request: FastifyRequest) {
  const session = await requireSession(db, request);
  if (session.role.systemKey !== 'administrator') forbidden('Administrator access is required.');
  return session;
}
