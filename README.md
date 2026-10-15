# Conversational Tool

SaaS monorepo for a conversational desktop + web product.

Paddle Billing checkout (M59) and subscription enforcement (M60) are implemented; production billing validation is `pnpm billing:validate` (M61). Gated cutover preflight is `pnpm cutover:preflight` (M62). Public launch remains blocked while M61 `productionBillingApproved` is false.

## Monorepo structure

```text
apps/           Application boundaries
packages/       Shared libraries
infrastructure/ Docker local infrastructure and future deployment notes
docs/           Architecture, development, security, and product docs
tests/          Cross-cutting architecture validation
```

### Applications

| App            | Role                                             |
| -------------- | ------------------------------------------------ |
| `apps/desktop` | Electron + React desktop application             |
| `apps/web`     | Next.js marketing site + customer-facing web app |
| `apps/admin`   | Next.js internal admin panel                     |
| `apps/api`     | Fastify backend API (`/api/v1`, health, OpenAPI) |
| `apps/worker`  | Node.js background worker                        |

### Shared packages

| Package               | Responsibility                                  |
| --------------------- | ----------------------------------------------- |
| `@project/ui`         | Tailwind/shadcn shared UI primitives and tokens |
| `@project/types`      | Shared domain types                             |
| `@project/validation` | Zod schemas and contracts                       |
| `@project/db`         | Drizzle schema, migrations, repositories        |
| `@project/redis`      | ioredis client factory and Redis health         |
| `@project/queue`      | BullMQ queues, jobs, processors, worker runtime |
| `@project/auth`       | Better Auth server, sessions, email abstraction |
| `@project/ai`         | AI + live transcription provider adapters       |
| `@project/realtime`   | Versioned realtime + transcription protocol     |
| `@project/billing`    | Plans/entitlements + Paddle checkout/subscriptions (M59–M61) |
| `@project/config`     | Typed configuration helpers                     |
| `@project/telemetry`  | Logging/observability abstractions              |

## Prerequisites

- **Node.js** `24.12` (see `.nvmrc`)
- **pnpm** `10.17.1` (pinned via `packageManager` in root `package.json`)
- **Docker Desktop** (required for local PostgreSQL/Redis starting in M2)

## Installation

```bash
pnpm install
```

Use the committed `pnpm-lock.yaml`. Do not introduce `package-lock.json` or `yarn.lock`.

## Local infrastructure (Docker)

Docker is required starting in M2 for PostgreSQL and Redis. Applications still run on the host.

| Service    | Host port |
| ---------- | --------- |
| PostgreSQL | `5432`    |
| Redis      | `6379`    |

```powershell
Copy-Item .env.example .env
pnpm infra:up
pnpm infra:health
```

| Command                   | Behavior                                          |
| ------------------------- | ------------------------------------------------- |
| `pnpm infra:up`           | Start PostgreSQL and Redis (detached)             |
| `pnpm infra:down`         | Stop containers; **keep** volumes                 |
| `pnpm infra:restart`      | Restart infrastructure                            |
| `pnpm infra:status`       | Show container status                             |
| `pnpm infra:logs`         | Tail infrastructure logs                          |
| `pnpm infra:health`       | Verify Docker, containers, ports, and URL shape   |
| `pnpm infra:reset`        | Destructive: remove containers **and** volumes    |
| `pnpm infra:persist-test` | Prove volumes survive restart (temporary markers) |

See [infrastructure/docker/README.md](infrastructure/docker/README.md).

## Database setup (PostgreSQL + Drizzle)

Requires Docker PostgreSQL from M2.

```powershell
Copy-Item .env.example .env
pnpm infra:up
pnpm infra:health
pnpm db:check
pnpm db:migrate
```

| Command            | Behavior                                     |
| ------------------ | -------------------------------------------- |
| `pnpm db:generate` | Generate migration from schema changes       |
| `pnpm db:migrate`  | Apply committed migrations to `DATABASE_URL` |
| `pnpm db:check`    | Validate Drizzle migration/schema config     |
| `pnpm db:studio`   | Open Drizzle Studio (local development only) |
| `pnpm db:push`     | Local-only schema push (not for CI/prod)     |

Verify API database readiness via `GET /health` (`dependencies.database`).

Details: [docs/development/database-development.md](docs/development/database-development.md).

## Backend API foundation

The API listens on `API_HOST`/`API_PORT` (default `127.0.0.1:3001`).

| Endpoint / path         | Purpose                                          |
| ----------------------- | ------------------------------------------------ |
| `GET /health`           | Composite readiness (M4-compatible)              |
| `GET /health/live`      | Process liveness (no dependency checks)          |
| `GET /health/ready`     | PostgreSQL + Redis readiness                     |
| `/api/v1`               | Versioned customer API boundary                  |
| `/api/v1/auth/*`        | Better Auth (email/password, sessions)           |
| `/api/v1/me`            | Account profile (GET/PATCH)                      |
| `/api/v1/me/workspaces` | Authenticated workspace memberships              |
| `/api/v1/me/sessions`   | Session list / revoke / revoke-others            |
| `/api/v1/devices`       | Device registry (register/list/heartbeat/revoke) |
| `/api/v1/admin/me`      | Administrator identity (auth + active grant)     |
| `/documentation`        | Swagger UI (dev/test; off in production)         |
| `/documentation/json`   | OpenAPI document                                 |

The backend supports authenticated account/profile APIs, idempotent personal-workspace provisioning, session management, a device registry, and a separate administrative authorization boundary. The customer web app (`apps/web`) provides registration, sign-in, and account management. The internal admin app (`apps/admin`) reuses Better Auth identity but requires an active `admin_users` grant. The Electron desktop app authenticates against the same Better Auth session API. Marketing site, team management, full admin operations, and subscription lifecycle remain later milestones. Production onboarding also requires the future transactional email provider.

Request correlation uses `x-request-id`. Configuration lives in root `.env` / `@project/config`. Generate `BETTER_AUTH_SECRET` locally (`openssl rand -base64 32`). Set `NEXT_PUBLIC_API_URL=http://localhost:3001` for web and admin apps. Include `http://localhost:3002` in `API_CORS_ORIGINS` and `AUTH_TRUSTED_ORIGINS`.

```bash
pnpm --filter @project/api dev
pnpm --filter @project/web dev
pnpm --filter @project/admin dev
pnpm api:test
```

### Admin bootstrap (operator CLI)

Customer identity ≠ platform administrator. After creating an eligible account through normal registration:

```powershell
pnpm admin:bootstrap -- --email you@example.com --confirm --allow-unverified
```

`--allow-unverified` is development/test only. There is no default admin password and no public bootstrap HTTP route.

### Customer web routes

| Path                                                   | Purpose                        |
| ------------------------------------------------------ | ------------------------------ |
| `/`                                                    | Application entry              |
| `/login`, `/register`                                  | Authentication                 |
| `/forgot-password`, `/reset-password`, `/verify-email` | Recovery / verification        |
| `/app`                                                 | Customer dashboard             |
| `/app/account`                                         | Profile settings               |
| `/app/workspaces`                                      | Personal workspace memberships |
| `/app/devices`                                         | Device registry                |
| `/app/sessions`                                        | Session management             |

### Internal admin routes (`apps/admin`, port 3002)

| Path             | Purpose                                      |
| ---------------- | -------------------------------------------- |
| `/`              | Admin entry                                  |
| `/login`         | Administrator sign-in                        |
| `/access-denied` | Authenticated non-admin / suspended denial   |
| `/admin`         | Protected shell + verified identity overview |

Details: [docs/architecture/api-architecture.md](docs/architecture/api-architecture.md), [docs/architecture/authentication.md](docs/architecture/authentication.md), [docs/architecture/account-and-workspaces.md](docs/architecture/account-and-workspaces.md), [docs/architecture/device-management.md](docs/architecture/device-management.md), [docs/architecture/customer-web-application.md](docs/architecture/customer-web-application.md), [docs/architecture/admin-authorization.md](docs/architecture/admin-authorization.md), [docs/architecture/admin-audit.md](docs/architecture/admin-audit.md), [docs/development/authentication-development.md](docs/development/authentication-development.md), [docs/development/account-and-device-development.md](docs/development/account-and-device-development.md), [docs/development/web-development.md](docs/development/web-development.md), [docs/development/admin-development.md](docs/development/admin-development.md).

## Redis and background jobs

Redis is required for API and worker development. PostgreSQL remains the permanent product database; Redis holds queue state and future ephemeral data.

```powershell
pnpm redis:health
pnpm worker:dev
pnpm queue:test
```

| Command             | Behavior                                                |
| ------------------- | ------------------------------------------------------- |
| `pnpm redis:health` | Direct Redis PING health check                          |
| `pnpm queue:test`   | Enqueue/process infrastructure `system.ping` end-to-end |
| `pnpm worker:dev`   | Start the background worker                             |

Architecture: API/service → `@project/queue` → BullMQ → Redis → worker → processor.

Details: [docs/architecture/redis-and-queues.md](docs/architecture/redis-and-queues.md), [docs/development/redis-development.md](docs/development/redis-development.md).

## Development

```bash
pnpm install
Copy-Item .env.example .env   # PowerShell
pnpm infra:up
pnpm infra:health
pnpm db:migrate
pnpm redis:health
pnpm dev
```

`pnpm dev` starts web, admin, api, desktop, and worker. Start Docker infrastructure separately with `pnpm infra:up`.

Start a single app:

```bash
pnpm --filter @project/api dev
pnpm --filter @project/web dev
pnpm --filter @project/admin dev
pnpm worker:dev
pnpm --filter @project/desktop dev
```

## Quality commands

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format
pnpm format:check
pnpm clean
```

## Environment files

- Copy `.env.example` to `.env` locally. Never commit `.env`.
- Infrastructure credentials in examples are **development-only**.
- Only configuration modules may read environment variables directly.
- Server-only secrets must never enter Next.js client bundles or Electron renderer code.

See `docs/development/local-development.md` and `docs/security/security-baseline.md`.

## UI development

Styling and shared components use **Tailwind CSS v4** and **shadcn/ui** via `@project/ui`. Bootstrap and competing UI frameworks are not used.

```bash
pnpm --filter @project/ui build
pnpm --filter @project/web dev
# Dev-only component showcase: http://localhost:3000/ui-showcase
```

See [design system architecture](docs/architecture/design-system.md) and [UI component development](docs/development/ui-component-development.md).

## Desktop development (Electron)

The desktop app is a Windows-first Electron shell with a floating assistant UI and central Better Auth sign-in. The shell can launch without Docker, but authentication requires the local API (and trusted origin `http://localhost:5173` in `AUTH_TRUSTED_ORIGINS`).

```powershell
pnpm --filter @project/desktop dev
pnpm desktop:test
pnpm --filter @project/desktop build
pnpm desktop:package
pnpm desktop:package:inspect
```

| Command                              | Behavior                                                |
| ------------------------------------ | ------------------------------------------------------- |
| `pnpm --filter @project/desktop dev` | Vite renderer + Electron with secure preload bridge     |
| `pnpm desktop:test`                  | IPC, auth lifecycle, security, and shell tests          |
| `pnpm desktop:package`               | Unsigned Windows unpacked artifact via electron-builder |
| `pnpm desktop:package:inspect`       | Reject secret-like files / missing packaged resources   |

Details: [Electron architecture](docs/architecture/electron-architecture.md), [desktop development](docs/development/desktop-development.md), [desktop auth decision](docs/decisions/0014-electron-desktop-authentication.md).

## Launch readiness (M58)

```powershell
pnpm release:candidate
pnpm release:validate:quick
pnpm release:validate:full
pnpm release:validate:desktop   # Windows
```

Details: [launch readiness](docs/development/launch-readiness.md), [incident runbook](docs/operations/incident-runbook.md), [M62 cutover checklist](docs/operations/m62-cutover-checklist.md) (do not execute cutover before M62).

## Documentation

- [Architecture overview](docs/architecture/overview.md)
- [Dependency rules](docs/architecture/dependency-rules.md)
- [Design system](docs/architecture/design-system.md)
- [Local development](docs/development/local-development.md)
- [Launch readiness](docs/development/launch-readiness.md)
- [End-to-end QA](docs/development/end-to-end-qa.md)
- [Integration testing](docs/development/integration-testing.md)
- [UI component development](docs/development/ui-component-development.md)
- [Security baseline](docs/security/security-baseline.md)
- [Monorepo decision](docs/decisions/0001-monorepo.md)
- [Docker infrastructure decision](docs/decisions/0002-docker-local-infrastructure.md)
- [Database architecture](docs/architecture/database.md)
- [Database development](docs/development/database-development.md)
- [Redis and queues](docs/architecture/redis-and-queues.md)
- [Redis development](docs/development/redis-development.md)
- [Redis/queue decision](docs/decisions/0006-redis-and-queue-architecture.md)
- [API architecture](docs/architecture/api-architecture.md)
- [API development](docs/development/api-development.md)
- [API architecture decision](docs/decisions/0007-api-architecture.md)
- [Authentication decision](docs/decisions/0008-authentication-framework.md)
- [Account/workspace/device decision](docs/decisions/0009-account-workspace-device-management.md)
- [Customer web portal decision](docs/decisions/0010-customer-web-auth-portal.md)
- [Admin authorization decision](docs/decisions/0011-admin-authorization-foundation.md)
- [Tailwind/shadcn design system decision](docs/decisions/0012-tailwind-shadcn-design-system.md)
- [Electron architecture](docs/architecture/electron-architecture.md)
- [Desktop development](docs/development/desktop-development.md)
- [Electron desktop foundation decision](docs/decisions/0013-electron-desktop-foundation.md)
- [Electron desktop authentication decision](docs/decisions/0014-electron-desktop-authentication.md)
- [Realtime protocol](docs/architecture/realtime-protocol.md)
- [Authenticated realtime protocol decision](docs/decisions/0015-authenticated-realtime-protocol.md)

## Status

M1–M13 are in place: monorepo, Docker Postgres/Redis, Drizzle, Redis/BullMQ jobs, Fastify HTTP API, Better Auth authentication, account/workspace/device/session APIs, the customer web authentication/account portal, the secure admin authorization foundation, the Tailwind CSS + shadcn/ui shared design system (`@project/ui`), the secure Electron floating desktop shell, Electron desktop authentication against the central session API, and the authenticated realtime WebSocket protocol foundation.
