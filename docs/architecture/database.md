# Database architecture

## PostgreSQL role

PostgreSQL is the primary relational store for durable product data. Local development uses the M2 Docker service on `localhost:5432`.

## Drizzle role

Drizzle ORM is the only application ORM/schema tool. Drizzle Kit generates and applies version-controlled migrations. Do not introduce Prisma, Sequelize, TypeORM, Knex, or alternate ORMs.

## Package boundary

```text
apps/api (and later apps/worker)
  ↓
@project/db
  ↓
PostgreSQL
```

`apps/web`, `apps/admin`, and `apps/desktop` must not connect to PostgreSQL.

## Schema structure

Schema lives under `packages/db/src/schema/` as focused files:

- `users.ts`
- `workspaces.ts`
- `workspace-members.ts`
- `enums.ts`

Future domains (devices, sessions, usage, billing, …) get their own schema files.

## Repository layer

Persistence operations live in repositories:

- `UsersRepository`
- `WorkspacesRepository`
- `WorkspaceMembersRepository`

Routes must not embed Drizzle queries. Flow:

```text
route → service/module → repository → db → PostgreSQL
```

## Migration strategy

Committed migrations under `packages/db/drizzle/migrations/` are authoritative.

Workflow:

1. Change schema source
2. `pnpm db:generate`
3. Review migration
4. `pnpm db:migrate`
5. Run integration tests
6. Validate clean-database migration
7. Commit schema + migration together

See `docs/decisions/0005-database-migration-strategy.md`.

## Transaction strategy

Use `withTransaction(db, async (tx) => …)` from `@project/db`.

Example invariant (future auth/onboarding):

User + Personal Workspace + Owner membership must succeed or fail together (`createUserWithPersonalWorkspace`).

## Identifiers

Application-generated UUID v4 via `crypto.randomUUID()` (`createId()`).

See `docs/decisions/0003-database-id-strategy.md`.

## Timestamps

UTC `timestamptz` columns named:

- `created_at`
- `updated_at`
- `deleted_at`

Repositories set `created_at`/`updated_at` on insert and `updated_at` on update. No automatic DB triggers.

## Soft deletion

`deleted_at IS NULL` means active. Repositories exclude soft-deleted rows by default. Permanent deletion belongs to a later privacy/retention milestone.

## Tenancy model

Foundational structure:

```text
User → Workspace → Workspace Membership
```

Rule: any customer-owned business data introduced after M3 must explicitly declare its tenancy scope (usually workspace-scoped). Do not accidentally create global tables without an architectural decision.

## Indexing rules

Add indexes only for known access patterns. M3 indexes:

| Index                                   | Why                        |
| --------------------------------------- | -------------------------- |
| `users_email_active_uidx`               | Unique active email lookup |
| `workspaces_slug_active_uidx`           | Unique active slug lookup  |
| `workspace_members_workspace_user_uidx` | Membership uniqueness      |
| `workspace_members_workspace_id_idx`    | List members by workspace  |
| `workspace_members_user_id_idx`         | List memberships by user   |

## Future schema map (not implemented in M3)

Later milestones may add (roadmap only):

accounts/authentication, devices, sessions, conversation_sessions, transcript_segments, questions, answers, screen_analyses, user_profiles, resumes, experiences, projects, skills, usage_events, usage_daily, plans, entitlements, subscriptions, feature_flags, prompt_versions, model_configs, admin_users, admin_audit_logs, notifications, support_tickets.
