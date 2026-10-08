# 0007 — API architecture

## Status

Accepted (M5)

## Context

M1–M4 established the monorepo, Docker infrastructure, PostgreSQL/Drizzle, and Redis/BullMQ. Before authentication and product endpoints, the HTTP layer needed consistent bootstrap, validation, errors, documentation, and test conventions.

## Decision

1. Keep **Fastify** as the sole backend HTTP framework.
2. Separate **`buildApp()`** (testable construction) from **server listen/shutdown**.
3. Use **explicit modular route registration** with a **`/api/v1`** version prefix.
4. Validate HTTP boundaries with **Zod**.
5. Centralize safe **API error** handling and status mapping.
6. Generate **OpenAPI** from route schemas; disable the docs UI in production by default.
7. Correlate requests with **request IDs** and structured logging with redaction.
8. Use a lightweight **application context** for dependency injection (no heavy DI framework).

## Consequences

- Future modules add routes/services under clear conventions without inventing per-feature infrastructure.
- Health semantics distinguish liveness vs readiness while preserving M4 `/health`.
- CORS is an explicit allowlist and is not treated as authentication.
- Browser/Electron clients never access PostgreSQL or Redis directly.
