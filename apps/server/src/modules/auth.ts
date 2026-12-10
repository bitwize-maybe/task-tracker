import { randomBytes } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { argon2id, hash, verify } from 'argon2';
import { loginSchema, signupSchema } from '@dreams/shared';
import { serializable } from '../database/client.js';
import { HttpError, parse } from '../http.js';
import { actorSelect, hashToken, requestTokenHash, requireSession, sessionCookie, sessionFor, sessionSeconds } from '../middleware/session.js';

export function hashPassword(password: string) {
  return hash(password, { type: argon2id });
}

function invalidCredentials(): never {
  throw new HttpError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
}

export const authRoutes: FastifyPluginAsync<{ db: PrismaClient; secureCookies: boolean }> = async (app, { db, secureCookies }) => {
  const dummyHash = await hashPassword(randomBytes(32).toString('hex'));
  const cookieOptions = { httpOnly: true, sameSite: 'strict' as const, secure: secureCookies, path: '/api' };

  async function startSession(
    request: FastifyRequest,
    reply: FastifyReply,
    resolveActor: (tx: Prisma.TransactionClient) => Promise<Prisma.UserGetPayload<{ select: typeof actorSelect }>>,
  ) {
    const token = randomBytes(32).toString('base64url');
    const priorTokenHash = requestTokenHash(request);
    const now = new Date();
    const actor = await serializable(db, async (tx) => {
      const current = await resolveActor(tx);
      if (priorTokenHash) {
        await tx.session.updateMany({ where: { tokenHash: priorTokenHash, revokedAt: null }, data: { revokedAt: now } });
      }
      await tx.session.create({ data: {
        tokenHash: hashToken(token),
        userId: current.id,
        expiresAt: new Date(now.getTime() + sessionSeconds * 1_000),
      } });
      return current;
    });
    reply.setCookie(sessionCookie, token, { ...cookieOptions, maxAge: sessionSeconds });
    return sessionFor(actor);
  }

  app.post('/auth/login', async (request, reply) => {
    const { email, password } = parse(loginSchema, request.body);
    const candidate = await db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
    const valid = await verify(candidate?.passwordHash ?? dummyHash, password);
    if (!candidate || !valid) invalidCredentials();

    return startSession(request, reply, async (tx) => {
      const current = await tx.user.findUnique({
        where: { id: candidate.id, active: true, email, passwordHash: candidate.passwordHash },
        select: actorSelect,
      });
      if (!current) invalidCredentials();
      return current;
    });
  });

  app.post('/auth/signup', async (request, reply) => {
    const { name, email, password } = parse(signupSchema, request.body);
    const passwordHash = await hashPassword(password);
    const session = await startSession(request, reply, async (tx) => {
      return tx.user.create({ data: { name, email, passwordHash }, select: actorSelect });
    });
    return reply.code(201).send(session);
  });

  app.post('/auth/logout', async (request, reply) => {
    const tokenHash = requestTokenHash(request);
    if (tokenHash) {
      await db.session.updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    return reply.clearCookie(sessionCookie, cookieOptions).code(204).send();
  });

  app.get('/auth/me', (request) => requireSession(db, request));
};
