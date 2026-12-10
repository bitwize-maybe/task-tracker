import { z } from 'zod';
import { permissionKeys } from './permissions.js';

const id = z.string().min(1).max(64);
const title = z.string().trim().min(1).max(200);
const description = z.string().max(20_000);
const email = z.string().trim().max(254).email().toLowerCase();
const password = z.string().min(8).max(128);
const name = z.string().trim().min(1).max(100);
const dueDate = z.string().date().refine((date) => !date.startsWith('0000-')).nullable();

export const paramsSchema = z.object({ id }).strict();
export const projectParamsSchema = z.object({ projectId: id }).strict();
export const projectEntityParamsSchema = projectParamsSchema.extend({ id });
export const projectMemberParamsSchema = projectParamsSchema.extend({ userId: id });
export const createProjectSchema = z.object({ name }).strict();
export const userSearchSchema = z.object({ q: name }).strict();
export const addMemberSchema = z.object({ userId: id, roleId: id }).strict();
export const updateMemberSchema = z.object({ roleId: id }).strict();
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) }).strict();
export const signupSchema = z.object({ name, email, password }).strict();
export const taskFilterSchema = z.object({
  archive: z.enum(['active', 'archived']).default('active'),
  q: z.string().trim().max(200).optional(),
  assigneeId: id.optional(),
  reviewerId: id.optional(),
}).strict();
export const createTaskSchema = z.object({
  title,
  columnId: id,
  description: description.optional(),
  dueDate: dueDate.optional(),
  assigneeId: id.nullable().optional(),
  reviewerId: id.nullable().optional(),
}).strict();
export const updateTaskSchema = z.object({ title, description, dueDate }).partial().strict();
export const moveTaskSchema = z.object({ columnId: id, index: z.number().int().min(0).optional() }).strict();
export const assigneeSchema = z.object({ assigneeId: id.nullable() }).strict();
export const reviewerSchema = z.object({ reviewerId: id.nullable() }).strict();
export const commentSchema = z.object({ body: z.string().trim().min(1).max(10_000) }).strict();
export const createUserSchema = z.object({ name, email, password, roleId: id, active: z.boolean().default(true) }).strict();
export const updateUserSchema = z.object({ name, email, password, roleId: id, active: z.boolean() }).partial().strict();
export const resetPasswordSchema = z.object({ password }).strict();
const roleFields = { name, description: z.string().trim().max(1_000), permissions: z.array(z.enum(permissionKeys)).max(permissionKeys.length) };
export const createRoleSchema = z.object({ ...roleFields, description: roleFields.description.default('') }).strict();
export const updateRoleSchema = z.object(roleFields).partial().strict();
