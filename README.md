# Dreams task tracker

A single shared Kanban board with account and role administration. Tasks have descriptions, assignees, reviewers, due dates and comments. Search and assignment filters are stored in the URL. Move cards by dragging or using the move controls; archive cards without losing their history of comments and assignments, then restore them to their original column.

## Run locally

Prerequisites: Docker Engine or Docker Desktop with the Compose v2 plugin, and internet access for images, npm packages and Prisma engine assets. Extract the archive, open the project directory and run:

```sh
docker compose up --build
```

Compose builds the images, applies the database migration and seeds demo accounts before serving the app at `http://localhost:8080`. PostgreSQL data stays in a named volume when services stop. Demo accounts and workflow columns are seeded without resetting existing data.

| Role | Email | Demo password |
| --- | --- | --- |
| Administrator | `admin@example.com` | `DreamsAdminDemo!` |
| Member | `member@example.com` | `DreamsMemberDemo!` |

These credentials are for a private local demo only. `.env.example` shows override variables for a fresh database. Changing seed passwords does not reset existing accounts. Browser and database ports bind to loopback. Do not expose this setup publicly; use private credentials and HTTPS with secure cookies for deployment.

## Try it

1. Sign in as Administrator. Open Users and create an account with the Member role. In Roles, create a custom role or edit Member permissions. Custom roles cannot open administration even when every task and comment permission is granted.
2. Sign in as the member. Add a task in Backlog with a description, deadline and assignee. Move it to In Progress and add a comment in its detail drawer. Reload and verify the move and comment persisted.
3. Archive the task and open Archive. Check that the task is read-only there, then restore it. Confirm the member cannot open `/admin/users`.

## Code and checks

- `apps/web`: React, TypeScript, Vite, scoped CSS and native drag-and-drop.
- `apps/server`: Fastify routes, session checks and permission enforcement.
- `packages/shared` and `prisma`: API schemas and types, PostgreSQL schema, migrations and demo seeds.
- `docs/architecture.md`: implementation and API contract. `PROMPTS.md` and `WORKLOG.md`: development records.

For checks outside Docker, use Node.js 22.12 or later and run `npm ci`, `npm run db:generate -w @dreams/server`, then `npm test`, `npm run typecheck`, and `npm run build`. The development web server (`npm run dev -w @dreams/web`) proxies `/api` to port 3000.

The production frontend build, both workspace type checks, and 37 unit tests passed. The PostgreSQL migration ran on a disposable PostgreSQL 17 database and running the demo seed twice left exactly two users, two roles and five columns. Docker Compose and browser automation were not verified in this runtime.

## Limits

The project targets a local demo, not public deployment. The dependency audit still flags Prisma tooling, Zod and esbuild. No activity timeline, labels, priorities, advanced filters, dark theme, role duplication or Markdown descriptions. The API supports permission-gated permanent deletion of archived tasks; the UI has no permanent-delete control. Refetching after writes replaces optimistic updates. Browser automation and same-field stale-write detection are not implemented.

The HTTP walkthrough also passed against the disposable PostgreSQL instance. To rerun it on a disposable Compose instance, set `DEMO_ADMIN_PASSWORD` and `DEMO_MEMBER_PASSWORD` to the seeded values and run `node tests/walkthrough.mjs --disposable http://127.0.0.1:8080/api`. The script creates test data and leaves its generated account deactivated.
