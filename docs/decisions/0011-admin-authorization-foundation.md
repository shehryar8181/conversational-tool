# 0011 — Secure admin authorization foundation

## Status

Accepted

## Context

The platform needs an internal administration application (`apps/admin`) that must not treat every authenticated customer as an operator. M6 already provides Better Auth identity and sessions. M8 provides the customer portal.

## Decision

1. Reuse the canonical Better Auth identity (`users` + sessions). Do not create a second password store or Better Auth server.
2. Store platform administration grants in `admin_users` with roles `SUPER_ADMIN`, `ADMIN`, `SUPPORT`, `ANALYST` and statuses `ACTIVE` / `SUSPENDED`.
3. Resolve permissions through a centralized server-side role→permission map.
4. Provision the first `SUPER_ADMIN` only via an explicit CLI (`pnpm admin:bootstrap`) with confirmation, eligibility checks, and an atomic audit record.
5. Keep `apps/admin` as an API client of Fastify; never import `@project/db` or auth server modules into the browser.
6. Record privileged events in `admin_audit_logs` with sanitized metadata.

## Consequences

- Ordinary customers remain unable to access `/api/v1/admin/*` or the protected admin shell.
- Future admin modules can share the same authorization and audit infrastructure.
- Admin UI route guards are UX only; PostgreSQL-backed checks remain authoritative.
