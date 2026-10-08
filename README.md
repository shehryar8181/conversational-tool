# Conversational Tool

SaaS monorepo foundation for a conversational desktop + web product. **M1 establishes architecture only** — product functionality begins in M2.

Payment integration (Stripe) is intentionally postponed until the end of the project.

## Monorepo structure

```text
apps/           Application boundaries
packages/       Shared libraries
infrastructure/ Docker and deployment (populated in later milestones)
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
| `@project/db`         | Database layer boundary (Drizzle later)         |
| `@project/auth`       | Auth interfaces and types                       |
| `@project/ai`         | AI provider abstractions                        |
| `@project/realtime`   | Realtime event contracts                        |
| `@project/billing`    | Plans/entitlements abstractions (no Stripe yet) |
| `@project/config`     | Typed configuration helpers                     |
| `@project/telemetry`  | Logging/observability abstractions              |

## Prerequisites

- **Node.js** `24.12` (see `.nvmrc`)
- **pnpm** `10.17.1` (pinned via `packageManager` in root `package.json`)

## Installation

```bash
pnpm install
```

Use the committed `pnpm-lock.yaml`. Do not introduce `package-lock.json` or `yarn.lock`.

## Development

```bash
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

M1 does **not** require PostgreSQL, Redis, AI API keys, or Stripe credentials.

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

- Copy `.env.example` files to local `.env` files as needed.
- Real secrets must never be committed.
- Only configuration modules may read environment variables directly.
- Server-only secrets must never enter Next.js client bundles or Electron renderer code.

See `docs/development/local-development.md` and `docs/security/security-baseline.md`.

## Documentation

- [Architecture overview](docs/architecture/overview.md)
- [Dependency rules](docs/architecture/dependency-rules.md)
- [Local development](docs/development/local-development.md)
- [Security baseline](docs/security/security-baseline.md)
- [Monorepo decision](docs/decisions/0001-monorepo.md)

## Status

Foundation is complete; product functionality begins in M2.
