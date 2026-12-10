import { Prisma } from '@prisma/client';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import type { output, ZodTypeAny } from 'zod';
import { paramsSchema } from '@dreams/shared';

export class HttpError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

export function parse<Schema extends ZodTypeAny>(schema: Schema, input: unknown): output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue.path.join('.');
  throw new HttpError(400, 'INVALID_INPUT', field ? `${field}: ${issue.message}` : issue.message);
}

export function requestId(request: FastifyRequest) {
  return parse(paramsSchema, { id: (request.params as { id?: string }).id }).id;
}

export function notFound(resource: string): never {
  throw new HttpError(404, 'NOT_FOUND', `${resource} not found.`);
}

export function forbidden(message = 'You do not have permission to do that.'): never {
  throw new HttpError(403, 'FORBIDDEN', message);
}

function sendError(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.code(status).send({ error: { code, message } });
}

export function errorHandler(error: FastifyError | Error, request: FastifyRequest, reply: FastifyReply) {
  if (error instanceof HttpError) return sendError(reply, error.status, error.code, error.message);
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return sendError(reply, 409, 'DUPLICATE', 'That name or email is already in use.');
    if (error.code === 'P2003' || error.code === 'P2034') return sendError(reply, 409, 'CONFLICT', 'The data changed. Refresh and try again.');
    if (error.code === 'P2025') return sendError(reply, 404, 'NOT_FOUND', 'The record no longer exists.');
  }
  const status = (error as FastifyError).statusCode;
  if (status && status >= 400 && status < 500) {
    return sendError(reply, status, 'INVALID_REQUEST', 'The request could not be accepted.');
  }
  request.log.error({ errorName: error.name, errorCode: (error as FastifyError).code }, 'Request failed');
  return sendError(reply, 500, 'INTERNAL_ERROR', 'The request could not be completed.');
}
