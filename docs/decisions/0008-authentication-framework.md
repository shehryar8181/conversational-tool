# 0008 — Authentication framework

## Status

Accepted (M6)

## Context

The platform needs a production-oriented authentication system for registration, email/password sign-in, sessions, password change/reset, email verification abstractions, rate limiting, and protected API access. M1–M5 already provide the monorepo, PostgreSQL/Drizzle `users` model, Redis/queues, and Fastify API foundation.

## Decision

1. Use **Better Auth** as the sole authentication framework.
2. Centralize server auth in **`@project/auth`**, mounted only through **`apps/api`** at `/api/v1/auth`.
3. Reuse the existing **`users`** table (map `name`→`display_name`, `image`→`avatar_url`, add `email_verified`).
4. Persist sessions/accounts/verifications/rate-limits in PostgreSQL via Drizzle migrations owned by `@project/db`.
5. Prefer Better Auth sessions/cookies over custom JWT issuance.
6. Represent email delivery with `AuthEmailSender`; defer real providers to a later milestone.
7. Enable email/password only in M6; defer social login, admin roles, Electron UI, and workspace onboarding APIs.

## Consequences

- One authoritative identity system for web, admin, and future Electron clients.
- No competing Passport/NextAuth server, no second user table, no second DB pool.
- Local development works without commercial auth/email credentials.
- Production onboarding remains blocked until transactional email is integrated.
