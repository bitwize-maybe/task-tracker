import cookie from '@fastify/cookie';
import type { PrismaClient } from '@prisma/client';
import Fastify from 'fastify';
import { prisma } from './database/client.js';
import { errorHandler, forbidden } from './http.js';
import { projectRoutes } from './modules/projects.js';
import { managementRoutes } from './modules/management.js';
import { authRoutes } from './modules/auth.js';
import { commentRoutes } from './modules/comments.js';
import { taskRoutes } from './modules/tasks.js';

export function createApp({ db = prisma, logger = false, secureCookies = process.env.SESSION_COOKIE_SECURE === 'true' }: {
  db?: PrismaClient;
  logger?: boolean;
  secureCookies?: boolean;
} = {}) {
  const app = Fastify({ logger, bodyLimit: 160_000 });
  app.register(cookie);
  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({
    error: { code: 'NOT_FOUND', message: 'Route not found.' },
  }));
  app.register(async (api) => {
    api.addHook('onRequest', async (request, reply) => {
      reply.header('Cache-Control', 'no-store');
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
        const fetchSite = request.headers['sec-fetch-site'];
        if (fetchSite === 'cross-site' || fetchSite === 'same-site') forbidden('Cross-origin writes are not allowed.');
      }
    });
    api.get('/health', async () => ({ status: 'ok' }));
    api.register(authRoutes, { db, secureCookies });
    api.register(projectRoutes, { db });
    const prefix = '/projects/:projectId';
    api.register(taskRoutes, { db, prefix });
    api.register(commentRoutes, { db, prefix });
    api.register(managementRoutes, { db, prefix });
  }, { prefix: '/api' });
  app.addHook('onClose', async () => db.$disconnect());
  return app;
}
