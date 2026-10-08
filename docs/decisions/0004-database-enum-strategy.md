# 0004 — Database enum strategy

## Status

Accepted (M3)

## Decision

Represent controlled finite values with PostgreSQL enums via Drizzle `pgEnum`.

Initial enums:

- `user_status`: `ACTIVE`, `DISABLED`
- `workspace_type`: `PERSONAL`, `TEAM`
- `workspace_member_role`: `OWNER`, `MEMBER`

## Rationale

- Enforces invariants at the database layer
- Keeps TypeScript and SQL aligned through Drizzle
- Avoids unconstrained free-text columns for status/type/role

## Consequences

- Adding values requires a migration
- Prefer additive enum changes; avoid renaming/removing values without a careful migration plan
- Use the same strategy consistently across future tables
