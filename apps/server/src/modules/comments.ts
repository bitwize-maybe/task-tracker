import type { Prisma, PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';
import { commentSchema, type Comment } from '@dreams/shared';
import { serializable } from '../database/client.js';
import { forbidden, notFound, parse, requestId } from '../http.js';
import { requirePermission, requireSession, userRefSelect } from '../middleware/session.js';
import { activeTask } from './tasks.js';

const authorRef = { author: { select: userRefSelect } } satisfies Prisma.CommentInclude;

function commentView(comment: Prisma.CommentGetPayload<{ include: typeof authorRef }>): Comment {
  return {
    id: comment.id, taskId: comment.taskId, author: comment.author, body: comment.body,
    createdAt: comment.createdAt.toISOString(), editedAt: comment.editedAt?.toISOString() ?? null,
  };
}

export const commentRoutes: FastifyPluginAsync<{ db: PrismaClient }> = async (app, { db }) => {
  app.get('/tasks/:id/comments', async (request) => {
    requirePermission(await requireSession(db, request), 'task.read');
    const taskId = requestId(request);
    if (await db.task.count({ where: { id: taskId } }) === 0) notFound('Task');
    const comments = await db.comment.findMany({
      where: { taskId }, include: authorRef, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return comments.map(commentView);
  });

  app.post('/tasks/:id/comments', async (request, reply) => {
    const comment = await serializable(db, async (tx) => {
      const actor = await requireSession(tx, request);
      requirePermission(actor, 'comment.create');
      const taskId = requestId(request);
      const { body } = parse(commentSchema, request.body);
      await activeTask(tx, taskId);
      return tx.comment.create({ data: { taskId, body, authorId: actor.user.id }, include: authorRef });
    });
    return reply.code(201).send(commentView(comment));
  });

  app.patch('/comments/:id', async (request) => commentView(await serializable(db, async (tx) => {
    const actor = await requireSession(tx, request);
    requirePermission(actor, 'comment.update_own');
    const id = requestId(request);
    const { body } = parse(commentSchema, request.body);
    const comment = await tx.comment.findUnique({ where: { id } });
    if (!comment) notFound('Comment');
    if (comment.authorId !== actor.user.id) forbidden('Only the author can edit a comment.');
    await activeTask(tx, comment.taskId);
    return tx.comment.update({ where: { id }, data: { body, editedAt: new Date() }, include: authorRef });
  })));

  app.delete('/comments/:id', async (request, reply) => {
    await serializable(db, async (tx) => {
      const actor = await requireSession(tx, request);
      const any = actor.permissions.includes('comment.delete_any');
      requirePermission(actor, any ? 'comment.delete_any' : 'comment.delete_own');
      const id = requestId(request);
      const comment = await tx.comment.findUnique({ where: { id } });
      if (!comment) notFound('Comment');
      if (!any && comment.authorId !== actor.user.id) forbidden('Only the author can delete this comment.');
      await activeTask(tx, comment.taskId);
      await tx.comment.delete({ where: { id } });
    });
    return reply.code(204).send();
  });
};
