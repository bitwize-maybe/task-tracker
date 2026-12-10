import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import {
  assigneeSchema, createTaskSchema, moveTaskSchema, reviewerSchema, taskFilterSchema, updateTaskSchema, type Task,
} from '@dreams/shared';
import { inProject, requirePermission } from '../middleware/project.js';
import { HttpError, notFound, parse, requestId } from '../http.js';
import { userRefSelect } from '../middleware/session.js';

const taskRefs = {
  reporter: { select: userRefSelect },
  assignee: { select: userRefSelect },
  reviewer: { select: userRefSelect },
  _count: { select: { comments: true } },
} satisfies Prisma.TaskInclude;

function taskView(task: Prisma.TaskGetPayload<{ include: typeof taskRefs }>): Task {
  return {
    id: task.id, number: task.number, title: task.title, description: task.description,
    columnId: task.columnId, position: task.position, reporter: task.reporter,
    assignee: task.assignee, reviewer: task.reviewer,
    dueDate: task.dueDate?.toISOString().slice(0, 10) ?? null,
    createdAt: task.createdAt.toISOString(), updatedAt: task.updatedAt.toISOString(),
    archivedAt: task.archivedAt?.toISOString() ?? null, commentCount: task._count.comments,
  };
}

function databaseDate(value: string | null | undefined) {
  return value == null ? value : new Date(`${value}T00:00:00.000Z`);
}

export async function activeTask(db: Prisma.TransactionClient, projectId: string, id: string) {
  const task = await db.task.findUnique({ where: { id, projectId }, select: { id: true, columnId: true, position: true, archivedAt: true } });
  if (!task) notFound('Task');
  if (task.archivedAt) throw new HttpError(409, 'TASK_ARCHIVED', 'Archived tasks are read-only.');
  return task;
}

async function checkColumn(db: Prisma.TransactionClient, projectId: string, id: string) {
  if (await db.column.count({ where: { id, projectId } }) === 0) notFound('Column');
}

async function checkAssignment(db: Prisma.TransactionClient, projectId: string, id: string | null | undefined) {
  if (id && await db.membership.count({ where: { projectId, userId: id, user: { active: true } } }) === 0) {
    notFound('Project member');
  }
}

async function nextPosition(db: Prisma.TransactionClient, projectId: string, columnId: string) {
  const result = await db.task.aggregate({ where: { projectId, columnId, archivedAt: null }, _max: { position: true } });
  return (result._max.position ?? -1) + 1;
}

export const taskRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/columns', (request) => inProject(db, request, 'task.read', (tx, { projectId }) =>
    tx.column.findMany({ where: { projectId }, select: { id: true, name: true, position: true }, orderBy: { position: 'asc' } })));

  app.get('/users', (request) => inProject(db, request, 'task.read', (tx, { projectId }) =>
    tx.user.findMany({ where: { active: true, memberships: { some: { projectId } } }, select: userRefSelect,
      orderBy: [{ name: 'asc' }, { id: 'asc' }] })));

  app.get('/tasks', (request) => inProject(db, request, 'task.read', async (tx, { projectId }) => {
    const { archive, q, assigneeId, reviewerId } = parse(taskFilterSchema, request.query);
    await checkAssignment(tx, projectId, assigneeId);
    await checkAssignment(tx, projectId, reviewerId);
    const numberQuery = q && /^#?\d+$/.test(q) ? Number(q.replace(/^#/, '')) : undefined;
    const number = numberQuery && numberQuery <= 2_147_483_647 ? numberQuery : undefined;
    const tasks = await tx.task.findMany({
      where: {
        projectId, archivedAt: archive === 'active' ? null : { not: null }, assigneeId, reviewerId,
        OR: q ? [
          ...(number ? [{ number }] : []),
          { title: { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' } },
          { description: { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' } },
        ] : undefined,
      },
      orderBy: archive === 'active'
        ? [{ column: { position: 'asc' } }, { position: 'asc' }, { number: 'asc' }]
        : [{ archivedAt: 'desc' }, { number: 'desc' }],
      include: taskRefs,
    });
    return tasks.map(taskView);
  }));

  app.get('/tasks/:id', (request) => inProject(db, request, 'task.read', async (tx, { projectId }) => {
    const task = await tx.task.findUnique({ where: { id: requestId(request), projectId }, include: taskRefs });
    if (!task) notFound('Task');
    return taskView(task);
  }));

  app.post('/tasks', async (request, reply) => {
    const task = await inProject(db, request, 'task.create', async (tx, actor) => {
      const { projectId } = actor;
      const { dueDate, ...input } = parse(createTaskSchema, request.body);
      if (input.assigneeId !== undefined) requirePermission(actor, 'task.assign');
      if (input.reviewerId !== undefined) requirePermission(actor, 'task.assign_reviewer');
      await checkColumn(tx, projectId, input.columnId);
      await checkAssignment(tx, projectId, input.assigneeId);
      await checkAssignment(tx, projectId, input.reviewerId);
      return tx.task.create({
        data: { ...input, projectId, dueDate: databaseDate(dueDate), reporterId: actor.user.id, position: await nextPosition(tx, projectId, input.columnId) },
        include: taskRefs,
      });
    });
    return reply.code(201).send(taskView(task));
  });

  app.patch('/tasks/:id', async (request) => taskView(await inProject(db, request, 'task.update', async (tx, { projectId }) => {
    const id = requestId(request);
    const { dueDate, ...input } = parse(updateTaskSchema, request.body);
    await activeTask(tx, projectId, id);
    return tx.task.update({ where: { id, projectId }, data: { ...input, dueDate: databaseDate(dueDate) }, include: taskRefs });
  })));

  app.patch('/tasks/:id/move', async (request) => taskView(await inProject(db, request, 'task.move', async (tx, { projectId }) => {
    const id = requestId(request);
    const { columnId, index } = parse(moveTaskSchema, request.body);
    await activeTask(tx, projectId, id);
    await checkColumn(tx, projectId, columnId);
    const cards = await tx.task.findMany({
      where: { projectId, columnId, archivedAt: null, id: { not: id } },
      orderBy: [{ position: 'asc' }, { number: 'asc' }], select: { id: true, position: true },
    });
    const position = Math.min(index ?? cards.length, cards.length);
    for (const [offset, card] of cards.entries()) {
      const updatedPosition = offset < position ? offset : offset + 1;
      if (card.position !== updatedPosition) {
        await tx.task.update({ where: { id: card.id, projectId }, data: { position: updatedPosition } });
      }
    }
    return tx.task.update({ where: { id, projectId }, data: { columnId, position }, include: taskRefs });
  })));

  for (const field of ['assignee', 'reviewer'] as const) {
    app.patch(`/tasks/:id/${field}`, async (request) => taskView(await inProject(db, request, field === 'assignee' ? 'task.assign' : 'task.assign_reviewer', async (tx, { projectId }) => {
      const id = requestId(request);
      const data = field === 'assignee' ? parse(assigneeSchema, request.body) : parse(reviewerSchema, request.body);
      await activeTask(tx, projectId, id);
      await checkAssignment(tx, projectId, 'assigneeId' in data ? data.assigneeId : data.reviewerId);
      return tx.task.update({ where: { id, projectId }, data, include: taskRefs });
    })));
  }

  app.post('/tasks/:id/archive', async (request) => taskView(await inProject(db, request, 'task.archive', async (tx, { projectId }) => {
    const id = requestId(request);
    const task = await tx.task.findUnique({ where: { id, projectId }, include: taskRefs });
    if (!task) notFound('Task');
    if (task.archivedAt) return task;
    return tx.task.update({ where: { id, projectId }, data: { archivedAt: new Date() }, include: taskRefs });
  })));

  app.post('/tasks/:id/restore', async (request) => taskView(await inProject(db, request, 'task.restore', async (tx, { projectId }) => {
    const id = requestId(request);
    const task = await tx.task.findUnique({ where: { id, projectId }, include: taskRefs });
    if (!task) notFound('Task');
    if (!task.archivedAt) return task;
    const position = await nextPosition(tx, projectId, task.columnId);
    return tx.task.update({ where: { id, projectId }, data: { archivedAt: null, position }, include: taskRefs });
  })));

  app.delete('/tasks/:id', async (request, reply) => {
    await inProject(db, request, 'task.delete', async (tx, { projectId }) => {
      const id = requestId(request);
      const task = await tx.task.findUnique({ where: { id, projectId }, select: { archivedAt: true } });
      if (!task) notFound('Task');
      if (!task.archivedAt) throw new HttpError(409, 'TASK_NOT_ARCHIVED', 'Archive the task before permanently deleting it.');
      await tx.task.delete({ where: { id, projectId } });
    });
    return reply.code(204).send();
  });
};
