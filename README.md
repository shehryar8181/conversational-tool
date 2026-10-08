# Conversational Tool

SaaS monorepo for a conversational desktop + web product.

Payment integration (Stripe) is intentionally postponed until the end of the project.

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
| `apps/api`     | Fastify backend API                              |
| `apps/worker`  | Node.js background worker                        |

### Shared packages

| Package               | Responsibility                                  |
| --------------------- | ----------------------------------------------- |
| `@project/ui`         | Presentational UI primitives                    |
| `@project/types`      | Shared domain types                             |
| `@project/validation` | Zod schemas and contracts                       |
| `@project/db`         | Drizzle schema, migrations, repositories        |
| `@project/auth`       | Auth interfaces and types                       |
| `@project/ai`         | AI provider abstractions                        |
| `@project/realtime`   | Realtime event contracts                        |
| `@project/billing`    | Plans/entitlements abstractions (no Stripe yet) |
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

## Development

```bash
pnpm install
Copy-Item .env.example .env   # PowerShell
pnpm infra:up
pnpm infra:health
pnpm db:check
pnpm db:migrate
pnpm dev
```

Start a single app:

```bash
pnpm --filter @project/api dev
pnpm --filter @project/web dev
pnpm --filter @project/admin dev
pnpm --filter @project/worker dev
pnpm --filter @project/desktop dev
```

Apps do not require Docker to start, but later milestones will use the local Postgres/Redis services.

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

## Documentation

- [Architecture overview](docs/architecture/overview.md)
- [Dependency rules](docs/architecture/dependency-rules.md)
- [Local development](docs/development/local-development.md)
- [Security baseline](docs/security/security-baseline.md)
- [Monorepo decision](docs/decisions/0001-monorepo.md)
- [Docker infrastructure decision](docs/decisions/0002-docker-local-infrastructure.md)
- [Database architecture](docs/architecture/database.md)
- [Database development](docs/development/database-development.md)

## Status

M1 foundation, M2 Docker infrastructure, and M3 PostgreSQL/Drizzle database foundation are in place. Redis application integration begins in M4.
