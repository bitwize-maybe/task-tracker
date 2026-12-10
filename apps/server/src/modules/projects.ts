import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { createProjectSchema, defaultColumnNames, memberPermissions } from '@dreams/shared';
import { serializable } from '../database/client.js';
import { parse } from '../http.js';
import { inProject, membershipSelect, projectView } from '../middleware/project.js';
import { requireSession } from '../middleware/session.js';

export const projectRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/projects', (request) => serializable(db, async (tx) => {
    const { user } = await requireSession(tx, request);
    const memberships = await tx.membership.findMany({ where: { userId: user.id }, select: membershipSelect,
      orderBy: [{ project: { name: 'asc' } }, { projectId: 'asc' }] });
    return memberships.map(projectView);
  }));

  app.get('/projects/:projectId', (request) => inProject(db, request, 'member', async (_tx, { project }) => project));

  app.post('/projects', async (request, reply) => {
    const created = await serializable(db, async (tx) => {
      const { user } = await requireSession(tx, request);
      const { name } = parse(createProjectSchema, request.body);
      const { id: projectId } = await tx.project.create({ data: { name }, select: { id: true } });
      const owner = await tx.role.create({ data: { projectId, name: 'Owner', systemKey: 'owner' } });
      await tx.role.create({ data: { projectId, name: 'Member', systemKey: 'member',
        permissions: { create: memberPermissions.map((key) => ({ key })) } } });
      await tx.column.createMany({ data: defaultColumnNames.map((name, position) => ({ projectId, name, position })) });
      const membership = await tx.membership.create({ data: { projectId, userId: user.id, roleId: owner.id }, select: membershipSelect });
      return projectView(membership);
    });
    return reply.code(201).send(created);
  });
};
