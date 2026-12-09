# Dreams — Task tracker implementation plan

**Variant 1 · Web application · Planning document**

Build a shared Kanban board where team members can create, assign, discuss, move and archive tasks. Administrators manage accounts and roles. **Only the built-in Administrator role can access administration.** Custom roles can grant task and comment permissions only.

## Contents

1. [Scope and priorities](#scope-and-priorities)
2. [Technology stack](#technology-stack)
3. [Authentication and permissions](#authentication-and-permissions)
4. [Board and task workflows](#board-and-task-workflows)
5. [Administration](#administration)
6. [Data model](#data-model)
7. [Backend routes](#backend-routes)
8. [Project structure](#project-structure)
9. [Interface design](#interface-design)
10. [Verification](#verification)
11. [Execution schedule](#execution-schedule)
12. [Startup and submission](#startup-and-submission)

## Scope and priorities

The Dreams brief suggests one to two hours and sets a four-hour limit from the start of work through packaging. Tool waits and testing count toward that limit. The schedule below uses the full allowance as a ceiling. The proposed design assumes one team, one shared board and one role per user.

| Priority | Deliverable |
|---|---|
| P0 — Required | Login, Member and Administrator roles, account and role management, board columns, task creation and editing, movement, archiving, descriptions, assignees, due dates, comments, persistent database and task web service |
| P1 — High | Custom roles, configurable permissions, reviewer assignment, drag and drop, persistent ordering, search, filters and archive restoration |
| P2 — Medium | Activity history, labels, priorities, optimistic updates and advanced filters |
| P3 — Optional | Dark theme, keyboard shortcuts, role duplication, Markdown descriptions and permanent deletion |

Complete one working member workflow and one administrator workflow first. If time runs short, defer optional features and protect the final hour for verification and packaging. Record unfinished work in the submission.

## Technology stack

| Layer | Proposed tools |
|---|---|
| Browser application | React, TypeScript and Vite |
| Interface | Tailwind CSS [Cascading Style Sheets], shadcn/ui and dnd-kit |
| Server data and forms | TanStack Query, React Hook Form and Zod |
| Backend | Node.js and Fastify |
| Database | PostgreSQL with Prisma for schema management, migrations and queries |
| Authentication | Server-side sessions and Argon2id password hashing |
| Tests | Vitest and Playwright |
| Startup | Docker Compose |

Keep both applications in one repository. Share request schemas, permission definitions and types across the browser and server.

## Authentication and permissions

Sign in with email and password. Provide input validation, a password visibility toggle, clear login errors and logout. Restore valid sessions on reload. Deactivating an account invalidates its sessions. Apply role changes on the next request.

| Role | Access |
|---|---|
| Administrator | All task and comment actions plus exclusive access to user and role management. The role is immutable. |
| Member | Built-in role with the configurable defaults below. |
| Custom role | An administrator selects a subset of the task and comment permissions. |

### Configurable permissions

| Action | Permission key | Member default |
|---|---|---|
| View tasks | `task.read` | Allow |
| Create tasks | `task.create` | Allow |
| Edit task details | `task.update` | Allow |
| Move or reorder tasks | `task.move` | Allow |
| Assign or remove an assignee | `task.assign` | Allow |
| Assign or remove a reviewer | `task.assign_reviewer` | Allow |
| Archive tasks | `task.archive` | Allow |
| Restore archived tasks | `task.restore` | Allow |
| Permanently delete tasks | `task.delete` | Deny |
| Add comments | `comment.create` | Allow |
| Edit own comments | `comment.update_own` | Allow |
| Delete own comments | `comment.delete_own` | Allow |
| Delete any comment | `comment.delete_any` | Deny |

The server checks the protected role identifier on every administrative request. The role editor and permission catalog expose only the keys above. Reject unknown keys and attempts to set the protected role identifier through custom role creation or editing.

Check permissions for each field on creation and update. A user with edit access alone cannot change an assignee, reviewer, column or archive state through a general update. Check comment ownership on the server. Hide unavailable controls in the browser.

## Board and task workflows

### Board

Start with **Backlog → To Do → In Progress → In Review → Done**. This sequence guides the team. Users with movement access may move a card between any two columns, including returning a reviewed task to In Progress.

- Display column counts, inline creation, loading indicators and useful empty states.
- Provide a move menu that works with a keyboard or touch. Add drag and drop for movement and reordering.
- Persist the destination column and position together. If an optimistic move fails, restore the previous order and show the error.
- Show the task number, title, assignee, reviewer, deadline, overdue state, priority, labels, comment count and action menu as those features become available.

### Task details

Open a side drawer so the user retains the board position and filters. Use a full-width view on small screens.

| Field | Type | Rule |
|---|---|---|
| Task number | Unique integer | Generated by the server |
| Title | Text | Required |
| Description | Text | Optional, with Markdown support if time permits |
| Status and position | Column reference and order value | Default to the selected column and append to its cards |
| Priority | Low, Medium, High or Critical | Default to Medium when enabled |
| Assignee and reviewer | Separate user references | Both optional and independently removable |
| Reporter | User reference | Set from the authenticated creator |
| Due date | Calendar date | Optional |
| Labels | Collection | Optional |
| Created and updated times | Timestamps | Managed by the server |
| Archived time | Nullable timestamp | Empty for active tasks |

### Search and filters

Search by task number, title and description. Combine filters for assignee, reviewer, reporter, priority, labels, due date and overdue status. Provide **My tasks** as a shortcut for the current assignee. Store filters in the page address so refreshing preserves the view. Provide a single reset action.

### Comments and activity

Show each comment with its author, timestamp and edited status. Allow authors to edit or delete their comments according to their permissions. If activity history is enabled, interleave comments and events chronologically. Record the actor and time for creation, movement, assignment, reviewer, priority, deadline, archive and restore events.

### Archive

Remove archived cards from the active board and retain their previous column. Provide a searchable archive with read-only task details. Restore a task to its previous column. If permanent deletion is implemented, require the dedicated permission and explicit confirmation.

## Administration

**Users** — Search and filter accounts, create users, edit profiles, assign roles, reset passwords and activate or deactivate accounts. Preserve historical references to deactivated users. Prevent deactivation or demotion of the last active administrator.

**Roles** — Show the name, description, user count and task and comment permissions for each role. Support custom role creation, editing and optional duplication. Block deletion of built-in roles and roles still assigned to users. Duplicating a role must never copy administrative access.

## Data model

| Entity | Relationships and purpose |
|---|---|
| User | Belongs to one Role. Stores profile, unique email, password hash and account status. |
| Role | Contains a name, description and protected system identifier for built-in roles. |
| RolePermission | Stores one unique role and permission key pair. |
| Session | Belongs to one User and records expiry and revocation. |
| Column | Stores the workflow stage and board display order. |
| Task | Belongs to a Column and references a reporter, optional assignee and optional reviewer. Stores task fields and sort position. |
| Comment | Belongs to a Task and an author. Stores text and edit timestamps. |
| Activity | Records a task, actor, event type, time and relevant previous and new values. |
| Label and TaskLabel | Connect tasks and labels through unique task and label pairs. |

## Backend routes

Expose a REST [Representational State Transfer] API [Application Programming Interface] over HTTP [Hypertext Transfer Protocol]. The following routes describe the planned contract, including optional features.

| Method | Route | Purpose |
|---|---|---|
| POST | `/auth/login`, `/auth/logout` | Start or end a session |
| GET | `/auth/me` | Return the current user, role and effective permissions |
| GET, POST | `/tasks` | List and filter tasks or create a task |
| GET, PATCH, DELETE | `/tasks/:id` | Read, edit or permanently delete a task |
| PATCH | `/tasks/:id/move` | Change column and position |
| PATCH | `/tasks/:id/assignee`, `/tasks/:id/reviewer` | Set or clear an assignment |
| POST | `/tasks/:id/archive`, `/tasks/:id/restore` | Change archive state |
| GET | `/tasks/:id/activity` | Retrieve task history |
| GET, POST | `/tasks/:id/comments` | List or create comments |
| PATCH, DELETE | `/comments/:id` | Edit or delete a comment |
| GET | `/columns`, `/labels`, `/users` | Supply board and assignment choices |

The authenticated assignment directory exposes only the user fields needed for selection. Keep full account records behind the administrator check.

### Administrator-only routes

| Method | Route | Purpose |
|---|---|---|
| GET, POST | `/admin/users` | List or create accounts |
| PATCH | `/admin/users/:id` | Edit account, role or activation status |
| POST | `/admin/users/:id/reset-password` | Reset a password |
| GET, POST | `/admin/roles` | List or create roles |
| PATCH, DELETE | `/admin/roles/:id` | Edit or delete an eligible role |
| GET | `/admin/permissions` | List configurable task and comment keys |

## Project structure

| Path | Responsibility |
|---|---|
| `apps/web/src/app/` | Application setup, routing and session initialization |
| `apps/web/src/pages/` | Login, board, archive and administration screens |
| `apps/web/src/features/` | Authentication, task editing, movement, filtering, comments, users and roles |
| `apps/web/src/entities/` | Task, user, role and comment components |
| `apps/web/src/shared/` | Request client, reusable controls, hooks and utilities |
| `apps/server/src/modules/` | Authentication, tasks, comments, users, roles and activity |
| `apps/server/src/middleware/` | Session, role and permission checks |
| `apps/server/src/database/` | Database connection and transaction helpers |
| `packages/shared/` | Validation schemas, permissions and types |
| `prisma/` | Database schema, migrations and demonstration data |
| `tests/`, `docs/`, `logs/` | Verification, documentation and exportable development records |

## Interface design

Use a compact layout inspired by Linear and GitHub Projects. Keep card titles prominent, use neutral surfaces and subtle borders, and pair priority colors with text. Support horizontal board scrolling and a collapsible sidebar. Add dark mode if time permits.

| Navigation item | Visibility |
|---|---|
| Board, My tasks, Archive | Users with task read access |
| Users, Roles | Administrators only |
| Profile and logout | All authenticated users |

## Verification

These are planned checks. Record actual results in the submission.

### Unit and integration checks

- Verify permission defaults, role restrictions, comment ownership, validation, ordering and filter combinations.
- Test login, logout, deactivation, role changes and session invalidation.
- Attempt restricted changes through both dedicated routes and general task creation and editing.
- Confirm a custom role with every configurable permission still receives a forbidden response from every administrative route.
- Verify that archiving preserves task data and that reloading preserves column order.

### End-to-end walkthrough

1. Sign in as Administrator, create a user and assign the Member role.
2. Sign in as that member. Create a task with a description, assignee and due date.
3. Move the card, comment on it, reload and verify that the changes persist.
4. Archive the task and verify that it disappears from the active board.
5. Confirm that the member cannot access account or role management through navigation or direct requests.
6. If custom roles are available, create a role that permits editing and denies assignment. Assign it to the test user and confirm that editing works while assignment fails.
7. If enabled, test reviewer assignment, restoration, permanent deletion restrictions and failed-move rollback.

## Execution schedule

Elapsed times are estimates. Begin the work log and prompt record with the first development action.

| Elapsed time | Planned work |
|---|---|
| 00:00–00:15 | Initialize the repository, logging, Docker services and database schema |
| 00:15–00:40 | Implement authentication, roles and access checks |
| 00:40–01:05 | Build task and comment routes |
| 01:05–01:45 | Build board, task details, movement and archiving |
| 01:45–02:10 | Complete user and role management |
| 02:10–02:30 | Add archive restoration, filtering and reviewer assignment as time allows |
| 02:30–03:00 | Close remaining required gaps, then add high-priority improvements |
| 03:00–03:30 | Run tests, verify access boundaries and correct defects |
| 03:30–04:00 | Verify startup from a clean extraction, finalize documentation and package the submission |

Stop at four hours, including any tool waits. Submit the current version and document remaining work.

## Startup and submission

The proposed prerequisite is Docker with Docker Compose. From the extracted project root, one command should build the application, install dependencies, prepare the database, seed demonstration accounts and start the services.

```bash
docker compose up --build
```

Verify that a second startup preserves existing data and avoids duplicate seed records. Include the verified local address and test credentials in the README.

### Submission checklist

- [ ] Include source code, dependency manifests and lockfiles, database migrations, seed scripts, tests, Docker configuration and a sample environment file.
- [ ] In `README.md`, document implemented features, architecture, key paths, prerequisites, startup, local address, test accounts, walkthroughs for both roles, test commands, results and known limitations.
- [ ] In `PROMPTS.md`, record every submitted prompt verbatim in chronological order, including follow-ups and retries. Preserve line breaks. Include time, tool, model, session and locations of supplied files and instructions.
- [ ] In `WORKLOG.md`, record start, finish, stages, total duration, run links, delegated work, manual checks and corrections. Include tools, model versions, effort settings, access method, agent roles and parallel runs where applicable.
- [ ] Record model input and output token counts and costs where available. Cite the source, label estimates and identify unavailable metrics.
- [ ] Include available timestamped session exports, applicable shareable rules, instructions, skills, agent definitions and MCP [Model Context Protocol] settings. Describe each connected service and its purpose. Record unavailable or inapplicable exports in the work log.
- [ ] Explain secret handling. Use test data and mark each removal of real credentials, tokens or personal data in prompts, logs and screenshots.
- [ ] Exclude installed dependencies, caches, temporary files, builds, local data and personal settings. Verify the single ZIP archive after extraction.

*Source for assignment requirements — Dreams, AI [Artificial Intelligence] Engineer test, Variant 1, pages 1–2. The technology choices, permission defaults and optional features are proposed implementation decisions.*
