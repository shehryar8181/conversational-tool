# Database development

## Prerequisites

1. Docker Desktop running
2. Dependencies installed (`pnpm install`)
3. `.env` configured from `.env.example`

## Setup

```powershell
Copy-Item .env.example .env
pnpm infra:up
pnpm infra:health
pnpm db:check
pnpm db:migrate
```

## Run database tests

Integration tests use a dedicated test database (`DATABASE_TEST_URL` or `<POSTGRES_DB>_test`).

```bash
pnpm --filter @project/db test
```

Clean-database reproducibility is covered inside the integration suite (`resetTestDatabaseSchema`).

Manual clean validation:

```powershell
# Ensure infra is up, then:
pnpm --filter @project/db test
# Re-run to confirm repeatability:
pnpm --filter @project/db test
```

## Open Drizzle Studio (development only)

```bash
pnpm db:studio
```

Do not expose Studio publicly. It is not a production admin UI.

## Change the schema

1. Edit files under `packages/db/src/schema/`
2. Generate migration:

   ```bash
   pnpm db:generate
   ```

3. Review SQL under `packages/db/drizzle/migrations/`
4. Apply:

   ```bash
   pnpm db:migrate
   ```

5. Run tests:

   ```bash
   pnpm --filter @project/db test
   pnpm test
   ```

6. Validate from a clean test database (integration suite does this)
7. Commit **schema + migration** together

## Optional local helper

```bash
pnpm db:push
```

`db:push` is local-development only. Committed migrations remain authoritative. Never use push in CI/production.

## Naming conventions

- PostgreSQL identifiers: `snake_case`
- Tables: plural (`users`, `workspaces`, `workspace_members`)
- Emails: trimmed + lowercased before persistence

## Troubleshooting

| Problem                    | Action                                                                |
| -------------------------- | --------------------------------------------------------------------- |
| `DATABASE_URL is missing`  | Copy `.env.example` → `.env`                                          |
| Connection refused         | `pnpm infra:up` then `pnpm infra:health`                              |
| Migration drift            | Reset test DB via integration tests; avoid hand-editing prod-like DBs |
| Duplicate email/membership | Expected `CONSTRAINT_VIOLATION` domain error                          |
