# 0003 — Database ID strategy

## Status

Accepted (M3)

## Decision

Use application-generated UUID v4 identifiers via `crypto.randomUUID()` (`createId()` in `@project/db`).

## Rationale

- Consistent across services without PostgreSQL extension setup
- Simple local/test generation
- Avoids mixing integer/serial IDs with UUIDs for core identity

## Consequences

- Primary keys are UUID columns populated by repositories/application code
- Future core entities should follow the same strategy unless a documented exception exists
