# Dreams development prompts

Session: `ses_da53f3497ffexQy8B2FpR9SKSx`; model route: `homelab/homelab-auto`. Tool use: see WORKLOG.md.

## 2026-12-09T12:21:54.594000+00:00

I want you to schafold the devcontainer for this project. The project's plan is:

# Dreams — Task Tracker Implementation Plan

## 1. Project scope

A web-based task tracker for team collaboration, featuring a Kanban board, task management, user administration and configurable role-based permissions.

**Time constraints**

- Target implementation time — 2 hours.
- Maximum implementation time — 4 hours.
- Deployment — single-command startup.
- Platform — desktop and mobile browsers.

## 2. Technology stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| UI [User Interface] | Tailwind CSS, shadcn/ui |
| Drag and drop | dnd-kit |
| Server state | TanStack Query |
| Forms | React Hook Form, Zod |
| Backend | Node.js, Fastify |
| Database | PostgreSQL |
| ORM [Object-Relational Mapping] | Prisma |
| Authentication | Session-based authentication |
| Testing | Vitest, Playwright |
| Deployment | Docker Compose |

Use a monorepo with shared validation schemas, permission definitions and types.

## 3. Authentication and authorization

### 3.1. Authentication

- Login with email and password.
- Logout.
- Persistent sessions.
- Password hashing using Argon2id.
- Protected application routes.
- Automatic session invalidation upon user deactivation.

### 3.2. Roles

Two predefined roles with support for custom roles.

| Role | Description |
|---|---|
| Administrator | Full application access and exclusive administrative capabilities |
| Member | Configurable task and comment permissions |
| Custom role | Administrator-defined collection of permissions |

Each user has one role. The administrator role is immutable.

### 3.3. Configurable permissions

| Permission | Identifier | Default member |
|---|---|:---:|
| View tasks | `task.read` | ✓ |
| Create tasks | `task.create` | ✓ |
| Edit tasks | `task.update` | ✓ |
| Move tasks | `task.move` | ✓ |
| Assign users | `task.assign` | ✓ |
| Assign reviewers | `task.assign_reviewer` | ✓ |
| Archive tasks | `task.archive` | ✓ |
| Restore tasks | `task.restore` | ✓ |
| Delete tasks permanently | `task.delete` | — |
| Create comments | `comment.create` | ✓ |
| Edit own comments | `comment.update_own` | ✓ |
| Delete own comments | `comment.delete_own` | ✓ |
| Delete any comment | `comment.delete_any` | — |

**Administrative capabilities are excluded from the configurable permission system.** Access to user and role management is determined exclusively by the administrator role.

Authorization is enforced on both the backend and frontend. The backend remains authoritative.

## 4. Application functionality

### 4.1. Login page

- Email and password inputs.
- Password visibility toggle.
- Input validation.
- Authentication error handling.
- Redirect authenticated users to the board.

### 4.2. Kanban board

Default workflow:

```mermaid
flowchart LR
    A[Backlog] --> B[To Do]
    B --> C[In Progress]
    C --> D[In Review]
    D --> E[Done]
    D --> C
```

Allow movement between any columns for users with the corresponding permission.

**Board capabilities**

- Drag and drop between columns.
- Reordering within columns.
- Persistent task ordering.
- Optimistic updates with rollback on failure.
- Inline task creation.
- Task count per column.
- Horizontal scrolling.
- Keyboard-accessible task movement.
- Empty and loading states.

**Task cards**

- Task number and title.
- Priority indicator.
- Assignee avatar.
- Reviewer avatar.
- Due date.
- Overdue indicator.
- Comment count.
- Labels.
- Context menu.

### 4.3. Task management

Open task details in a side drawer, preserving the board context.

| Field | Type | Required |
|---|---|:---:|
| Title | String | ✓ |
| Description | Markdown | |
| Status | Column reference | ✓ |
| Priority | Enum | ✓ |
| Assignee | User reference | |
| Reviewer | User reference | |
| Reporter | User reference | ✓ |
| Due date | Date | |
| Labels | Collection | |
| Created at | Timestamp | ✓ |
| Updated at | Timestamp | ✓ |
| Archived at | Timestamp | |

**Priority levels**

- Low
- Medium
- High
- Critical

**Available actions**

- Create.
- Edit.
- Assign or unassign a user.
- Assign or remove a reviewer.
- Change priority.
- Move between columns.
- Archive.
- Restore.
- Permanently delete with confirmation.

### 4.4. Search and filtering

- Full-text search by title and description.
- Search by task number.
- Filter by assignee.
- Filter by reviewer.
- Filter by reporter.
- Filter by priority.
- Filter by labels.
- Filter by due date.
- Show overdue tasks.
- Show tasks assigned to the current user.
- Reset all filters.

Support multiple simultaneous filters and persist filter state in the URL [Uniform Resource Locator].

### 4.5. Comments and activity history

**Comments**

- Create comments.
- Edit own comments.
- Delete comments according to permissions.
- Display author, timestamp and edited status.

**Activity history**

Automatically record:

- Task creation.
- Status changes.
- Assignment changes.
- Reviewer changes.
- Priority changes.
- Due date changes.
- Archiving and restoration.

Display comments and activity events in a chronological timeline.

### 4.6. Archive

A separate page containing archived tasks.

- Search and filtering.
- View task details.
- Restore tasks to their previous column.
- Permanently delete tasks with confirmation.

Archived tasks are read-only until restored.

## 5. Administration panel

Accessible exclusively to administrators.

### 5.1. User management

- View all users.
- Search and filter users.
- Create users.
- Edit user information.
- Assign roles.
- Reset passwords.
- Activate and deactivate accounts.

Deactivated users retain their historical task and comment associations.

### 5.2. Role management

- Create custom roles.
- Edit role names and descriptions.
- Configure task and comment permissions using checkboxes.
- Duplicate existing roles.
- Delete unused custom roles.
- Display the number of users assigned to each role.

**Restrictions**

- The administrator role cannot be modified or deleted.
- Administrative capabilities cannot be granted to custom roles.
- Roles assigned to users cannot be deleted.
- The last active administrator cannot be deactivated or demoted.

## 6. Database architecture

```mermaid
erDiagram
    ROLE ||--o{ USER : assigned
    ROLE ||--o{ ROLE_PERMISSION : contains
    USER ||--o{ TASK : reports
    USER o|--o{ TASK : executes
    USER o|--o{ TASK : reviews
    COLUMN ||--o{ TASK : contains
    TASK ||--o{ COMMENT : receives
    USER ||--o{ COMMENT : writes
    TASK ||--o{ ACTIVITY : records
    USER ||--o{ ACTIVITY : performs
    USER ||--o{ SESSION : owns
    TASK }o--o{ LABEL : tagged
```

| Entity | Purpose |
|---|---|
| `User` | Credentials, profile, role and account status |
| `Role` | Role definition and system role identifier |
| `RolePermission` | Configurable permissions assigned to a role |
| `Session` | Authentication sessions |
| `Column` | Workflow stages and display order |
| `Task` | Task information, relationships and position |
| `Comment` | Task discussion |
| `Activity` | Recorded task changes |
| `Label` | Task categorization |
| `TaskLabel` | Many-to-many task and label relationships |

## 7. Backend architecture

REST [Representational State Transfer] API [Application Programming Interface].

### Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/login` | Authenticate |
| POST | `/auth/logout` | Terminate session |
| GET | `/auth/me` | Retrieve current user and permissions |

### Tasks

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/tasks` | Retrieve and filter tasks |
| GET | `/tasks/:id` | Retrieve task details |
| POST | `/tasks` | Create task |
| PATCH | `/tasks/:id` | Update task |
| PATCH | `/tasks/:id/move` | Update column and position |
| PATCH | `/tasks/:id/assignee` | Update assignee |
| PATCH | `/tasks/:id/reviewer` | Update reviewer |
| POST | `/tasks/:id/archive` | Archive task |
| POST | `/tasks/:id/restore` | Restore task |
| DELETE | `/tasks/:id` | Permanently delete task |
| GET | `/tasks/:id/activity` | Retrieve activity history |

### Comments

| Method | Endpoint |
|---|---|
| GET | `/tasks/:id/comments` |
| POST | `/tasks/:id/comments` |
| PATCH | `/comments/:id` |
| DELETE | `/comments/:id` |

### Reference data

| Method | Endpoint |
|---|---|
| GET | `/columns` |
| GET | `/labels` |
| GET | `/users` |

The public-facing user directory returns only information required for task assignment.

### Administration

All `/admin/*` routes require the administrator role.

| Method | Endpoint |
|---|---|
| GET, POST | `/admin/users` |
| PATCH | `/admin/users/:id` |
| POST | `/admin/users/:id/reset-password` |
| GET, POST | `/admin/roles` |
| PATCH, DELETE | `/admin/roles/:id` |
| GET | `/admin/permissions` |

## 8. Frontend architecture

Feature-oriented modular structure.

```text
apps/
  web/
    src/
      app/
      pages/
        login/
        board/
        archive/
        administration/
      features/
        authentication/
        task-management/
        task-movement/
        task-filtering/
        comments/
        user-management/
        role-management/
      entities/
        task/
        user/
        role/
        comment/
      shared/
        api/
        ui/
        hooks/
        utils/

  server/
    src/
      modules/
        auth/
        tasks/
        comments/
        users/
        roles/
        activity/
      middleware/
      database/

packages/
  shared/
    schemas/
    permissions/
    types/

prisma/
tests/
docs/
```

## 9. Design direction

A minimalist productivity application inspired by Linear and GitHub Projects.

- Neutral color palette.
- Compact information-dense task cards.
- Subtle borders and shadows.
- Consistent typography and spacing.
- Color-coded priorities.
- Collapsible navigation sidebar.
- Task details displayed in a side drawer.
- Light and dark themes.
- Responsive layout.

### Navigation

| Section | Visibility |
|---|---|
| Board | Users with task read access |
| My tasks | Users with task read access |
| Archive | Users with task read access |
| Users | Administrators |
| Roles | Administrators |
| Profile | All authenticated users |

## 10. Testing strategy

### Unit tests

- Permission resolution.
- Role restrictions.
- Input validation.
- Task ordering.
- Comment ownership.
- Filter logic.

### Integration tests

- Authentication and session management.
- Task lifecycle.
- Unauthorized operations.
- Role and permission updates.
- User deactivation.
- Archive and restoration.
- Prevention of permission bypass through generic task updates.

### End-to-end tests

1. Administrator creates a custom role.
2. Administrator creates a user and assigns that role.
3. User logs in.
4. User creates and edits a task.
5. User assigns a reviewer.
6. User moves the task between columns.
7. User adds a comment.
8. User archives and restores the task.
9. User attempts a restricted operation.
10. Administrator modifies the role and verifies the updated access.

## 11. Implementation priorities

Given the assignment's four-hour limit, the extended feature set should be implemented incrementally.

| Priority | Features |
|---|---|
| **P0 — Required** | Authentication, predefined roles, user management, role assignment, board, task creation and editing, movement, archiving, assignee, deadline, comments, database, API |
| **P1 — High** | Custom roles, configurable permissions, reviewer, drag and drop, persistent ordering, search, filters, archive restoration |
| **P2 — Medium** | Activity history, labels, priorities, optimistic updates, advanced filtering |
| **P3 — Optional** | Dark theme, keyboard shortcuts, role duplication, Markdown rendering, permanent deletion |

## 12. Execution schedule

| Time | Phase |
|---|---|
| 00:00–00:15 | Project initialization, Docker, database schema, logging setup |
| 00:15–00:40 | Authentication and authorization |
| 00:40–01:05 | Task management backend and comments |
| 01:05–01:45 | Kanban board and task details |
| 01:45–02:10 | Administration panel and role management |
| 02:10–02:30 | Archive, filtering and reviewer assignment |
| 02:30–03:00 | Additional features and visual refinement |
| 03:00–03:30 | Testing and bug fixes |
| 03:30–04:00 | Documentation, clean startup verification and packaging |

This is an aggressive schedule. Optional features should be dropped if the required functionality falls behind.

## 13. Submission requirements

The final archive should contain:

```text
dreams/
  apps/
  packages/
  prisma/
  tests/
  docs/
  logs/
  compose.yaml
  package.json
  .env.example
  README.md
  PROMPTS.md
  WORKLOG.md
```

**Startup command**

```bash
docker compose up --build
```

Automatically initialize the database, apply migrations, seed demonstration data and start the application.

**Documentation**

- `README.md` — architecture, prerequisites, startup, test accounts, verification scenarios, test results and limitations.
- `PROMPTS.md` — verbatim prompts in chronological order, timestamps, models, tools and session identifiers.
- `WORKLOG.md` — execution timeline, delegated work, manual verification, corrections, model settings, token consumption and costs where available.
- `logs/` — available session exports, applicable instructions, agent definitions and tool configurations, with sensitive information redacted.

**Start recording prompts and execution history from the beginning of development.** The assignment explicitly evaluates the development process alongside the resulting application. 

## 2026-12-09T12:23:50.152000+00:00

@../debian-devcontainer @../devtools-image @../devcontainer-features 
