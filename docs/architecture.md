# Technical design

One shared Kanban board, one role per account. React owns presentation; Fastify exposes JSON under `/api`; PostgreSQL owns state and Prisma migrations. The Nginx frontend serves the SPA and proxies `/api` on the same origin. The API starts after PostgreSQL is healthy and migrations and demo seeds complete.

## API contract

- Auth: `POST /api/auth/login` takes `{email,password}`. Login and `GET /api/auth/me` return `{user,role,permissions}`. `POST /api/auth/logout` revokes the cookie-backed session.
- Board: `GET /api/columns`, `/api/users`, and `/api/tasks` return arrays. Task filters combine `archive`, `q`, `assigneeId`, and `reviewerId`. Create with `title` and `columnId`; pass description, calendar due date (`YYYY-MM-DD`), assignee and reviewer only as needed and permitted.
- Task updates: `PATCH /api/tasks/:id` edits title, description and due date only. `/move` takes `{columnId,index?}`; an omitted index appends, otherwise the zero-based index applies after removing the moved card. `/assignee` and `/reviewer` accept their respective nullable IDs. `/archive` and `/restore` are POST actions; restore appends to the previous column.
- Comments: `/api/tasks/:id/comments` lists or creates comments. `PATCH` and `DELETE /api/comments/:id` enforce author or moderation permissions. Comment bodies are plain text.
- Admin: `/api/admin/users`, `/api/admin/roles`, and `/api/admin/permissions` expose account and role management. The immutable `administrator` system key is the only admin grant. Public role inputs cannot set system keys.

## Enforcement

Passwords use Argon2id. Only hashes of opaque session tokens are stored. Sessions check the current account and role on each request. Require `task.read` plus the action-specific permission for task and comment writes. Archive retains data and locks ordinary edits. Transactions protect ordering and the last active administrator. The board keeps server-confirmed ordering; indexed reordering is disabled while filtering because the displayed position is not the full column position. Editors submit only changed fields; simultaneous writes to the same field do not have a revision check.
