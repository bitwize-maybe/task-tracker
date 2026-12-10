import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import type { Session } from '@dreams/shared';
import { HttpError } from '../http.js';

export const sessionCookie = 'dreams_session';
export const sessionSeconds = 7 * 24 * 60 * 60;
export const roleRefSelect = { id: true, name: true, systemKey: true } as const;
export const userRefSelect = { id: true, name: true } as const;
export const actorSelect = { ...userRefSelect, email: true } satisfies Prisma.UserSelect;

export function sessionFor(user: Prisma.UserGetPayload<{ select: typeof actorSelect }>): Session {
  return { user };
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
