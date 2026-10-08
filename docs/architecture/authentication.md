# Authentication architecture (M6)

## Framework choice

Authentication uses **Better Auth** (`better-auth` + `@better-auth/drizzle-adapter`) as the single authoritative server-side identity system. Password hashing, session cookies, CSRF/trusted-origin checks, verification/reset tokens, and auth rate limiting are provided by the framework — not reimplemented.

## Request path

```text
Next.js web / Next.js admin / Electron (future clients)
        │
        ▼
   Fastify API  (/api/v1/auth/*)
        │
        ▼
   @project/auth  (createAuth, session helpers, email abstraction)
        │
        ▼
   Better Auth
        │
        ▼
   @project/db  (Drizzle schema + shared PostgreSQL pool)
        │
        ▼
   PostgreSQL
```

Clients must not initialize a second authentication server. Future web/admin Better Auth **clients** talk to this API. Electron must use a browser-based OAuth/PKCE-style flow in a later milestone and must never receive server secrets.

## Package boundaries

| Package / app     | Owns                                                                          |
| ----------------- | ----------------------------------------------------------------------------- |
| `@project/auth`   | Better Auth config, session helpers, email sender interface, safe projections |
| `@project/db`     | `users` + auth tables, migrations, lookups                                    |
| `@project/config` | `BETTER_AUTH_*` / `AUTH_*` validated settings                                 |
| `apps/api`        | Fastify mount, CORS credentials, protected pre-handlers                       |

## User table mapping

The existing `users` table is the identity model. There is **no** `auth_users` table.

| Better Auth field | PostgreSQL / Drizzle               |
| ----------------- | ---------------------------------- |
| `name`            | `display_name` / `displayName`     |
| `image`           | `avatar_url` / `avatarUrl`         |
| `emailVerified`   | `email_verified` / `emailVerified` |
| `email`           | `email` (normalized)               |
| `id`              | `users.id` (UUID)                  |

Additional server-owned fields: `status`, `deleted_at` (`input: false`).

## Authentication tables

| Table                | Purpose                                          |
| -------------------- | ------------------------------------------------ |
| `auth_sessions`      | Database-backed sessions                         |
| `auth_accounts`      | Credential / provider accounts (password hashes) |
| `auth_verifications` | Email verification and reset tokens              |
| `auth_rate_limits`   | Shared DB-backed auth rate-limit counters        |

Schema is owned by `@project/db` and applied only through Drizzle migrations.

## Password storage

Better Auth hashes passwords with its supported default algorithm (framework-managed; typically scrypt/argon2 depending on version). The application never implements custom salts or password crypto. Hashes live in `auth_accounts.password` and are never returned to clients or logged.

Password policy: minimum **12**, maximum **128** characters. No mandatory composition rules.

## Session management

- Absolute lifetime: **7 days** (`AUTH_SESSION_LIFETIME_SECONDS`, default `604800`)
- Update/refresh age: **1 day** (`AUTH_SESSION_UPDATE_AGE_SECONDS`, default `86400`)
- Cookies: `HttpOnly`, `SameSite=Lax`, `Secure` in production
- Sign-out and password reset revoke sessions via Better Auth
- Password change forces `revokeOtherSessions`

Expired session rows may remain until a later worker cleanup job; they are not accepted after expiry.

## Cookie and CORS policy

- Trusted origins: `AUTH_TRUSTED_ORIGINS` (and API CORS allowlist)
- Credentialed CORS only for allowlisted origins (never `*`)
- Better Auth trusted-origin / CSRF protections remain enabled
- CORS is not authentication

## Rate limiting

Enabled in all environments (`AUTH_RATE_LIMIT_ENABLED`, default true). Storage: **PostgreSQL** (`auth_rate_limits`) so multiple API instances share counters. Sensitive paths use tighter custom rules (sign-in, sign-up, password reset, verification).

## Disabled / soft-deleted accounts

| Condition                                  | Behavior                                   |
| ------------------------------------------ | ------------------------------------------ |
| `status = ACTIVE` and `deleted_at IS NULL` | May authenticate                           |
| `status = DISABLED`                        | Sign-in and protected session use rejected |
| `deleted_at IS NOT NULL`                   | Must not authenticate                      |

Enforced on session creation and on `getAuthSession` / `requireAuthSession`.

## Email delivery abstraction

`AuthEmailSender` in `@project/auth` supports verification and password-reset messages.

| Environment           | Behavior                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| Development (default) | `AUTH_EMAIL_DELIVERY_ENABLED=false`, verification not required; unavailable sender does not pretend delivery |
| Tests                 | `FakeEmailSender` captures messages in memory                                                                |
| Production            | Startup requires verification + delivery; unavailable sender rejected                                        |

**Production account onboarding is not launch-ready** until the later transactional email provider milestone.

## Protected API integration

- Mount: `POST|GET /api/v1/auth/*`
- Helpers: `getAuthSession`, `requireAuthSession`
- Probe route: `GET /api/v1/auth-probe/me` (template for future modules)
- Health endpoints remain public

## Future Electron boundary

- Launch system browser → SaaS web/API auth
- Prefer official Better Auth desktop / PKCE patterns
- Store only OS-backed secrets; expose typed IPC only
- Never embed Better Auth server or `BETTER_AUTH_SECRET` in the renderer

## Deliberately deferred

Social login, production email providers, web/admin login UI, Electron deep links, workspace provisioning APIs, admin roles, billing.
