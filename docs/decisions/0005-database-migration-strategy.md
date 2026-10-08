# 0005 — Database migration strategy

## Status

Accepted (M3)

## Decision

Use migration-first development with Drizzle Kit.

- Schema source of truth: `packages/db/src/schema/`
- Authoritative applied history: committed files in `packages/db/drizzle/migrations/`
- `pnpm db:push` may exist for local experimentation only and is never CI/production truth

## Workflow

1. Change schema source
2. `pnpm db:generate`
3. Review generated migration
4. `pnpm db:migrate`
5. Run integration tests
6. Validate clean-database migration
7. Commit schema + migration together

## Rationale

- Reproducible environments from empty databases
- Reviewable SQL history in Git
- Prevents silent schema drift between developers/agents
