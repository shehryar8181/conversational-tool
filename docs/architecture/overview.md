# Architecture overview

This repository is a pnpm + Turborepo monorepo. Applications own runtime boundaries; shared packages own reusable contracts and primitives.

## Applications

### Electron desktop (`apps/desktop`)

Native desktop shell with three layers:

1. **Main** — OS capabilities, windows, IPC, security policy, future capture/audio services
2. **Preload** — explicitly exposed safe APIs only (`window.desktopAPI`)
3. **Renderer** — floating assistant UI via Tailwind/shadcn/`@project/ui`; no Node.js integration

M11 ships the secure floating shell and window controls only. Authentication, capture, transcription, AI, and realtime arrive in later milestones. See [electron-architecture.md](./electron-architecture.md).

### Next.js web (`apps/web`)

Public marketing experience and future customer account area.

### Next.js admin (`apps/admin`)

Internal administration only. Intentionally separate from `apps/web` even though both use Next.js. They may share `@project/ui` primitives, not business page/layout components.

### Fastify API (`apps/api`)

HTTP API with modular bootstrap, `/api/v1` version boundary, centralized errors/validation, OpenAPI, and health probes (`/health`, `/health/live`, `/health/ready`). Domain module placeholders exist under `src/modules/`; product routes arrive in later milestones. Enqueues jobs through `@project/queue` (producer only).

### Worker (`apps/worker`)

Background consumer for BullMQ jobs via `@project/queue`. Reports readiness (`STARTING` / `READY` / `DRAINING` / `STOPPED` / `ERROR`) and processes the infrastructure `system.ping` diagnostic job.

## Development infrastructure

### PostgreSQL

- Primary relational database
- Local development service in Docker (`postgres:16.10-alpine`)
- Reachable from the host at `localhost:5432`
- Application access through `@project/db` (Drizzle schema, migrations, repositories) as of **M3**
- Foundational tables: `users`, `workspaces`, `workspace_members`

### Redis

- Ephemeral/fast infrastructure service (not permanent product storage)
- Local development service in Docker (`redis:7.4.2-alpine`)
- Reachable from the host at `localhost:6379`
- Application access through `@project/redis` + `@project/queue` (BullMQ) as of **M4**

### Docker

- Used for local infrastructure reproducibility via root `docker-compose.yml`
- Network: `saas-local`; volumes: `postgres-data`, `redis-data`
- Required for API/worker development once database and Redis integrations are active

## Future infrastructure

| Concern             | Milestone notes                                              |
| ------------------- | ------------------------------------------------------------ |
| PostgreSQL          | Local Docker in M2; app access via `@project/db` in M3       |
| Redis / queues      | Local Docker in M2; `@project/redis` + BullMQ in M4          |
| Object storage      | S3-compatible storage for later media/document needs         |
| AI provider layer   | `@project/ai` text + transcription + answer engine (M14–M17) |
| Realtime layer      | Contracts in `@project/realtime`; transport later            |
| Billing | `@project/billing` + Paddle checkout/subscriptions (M59–M60); production validation M61 |

## Shared packages

Shared packages provide typed boundaries without coupling to a single app. Apps depend on packages; packages never depend on apps. See [dependency-rules.md](./dependency-rules.md).

## Domain ownership

| Domain   | Ownership                                                          |
| -------- | ------------------------------------------------------------------ |
| AUTH     | Identity, sessions, login, OAuth, token management                 |
| USERS    | Accounts, profile metadata, account state                          |
| DEVICES  | Desktop registrations, revocation, app versions                    |
| SESSIONS | Communication sessions and lifecycle                               |
| REALTIME | Live connection and event protocol                                 |
| AI       | Provider routing, transcription, understanding, generation, vision |
| PROFILES | Resume, experiences, projects, skills, personal context            |
| USAGE    | Metering, quotas, consumption                                      |
| BILLING  | Plans, entitlements, subscriptions, future Stripe                  |
| ADMIN    | Administrative operations, audits, platform controls               |
