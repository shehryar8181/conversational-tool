# Architecture overview

This repository is a pnpm + Turborepo monorepo. Applications own runtime boundaries; shared packages own reusable contracts and primitives.

## Applications

### Electron desktop (`apps/desktop`)

Native desktop shell with three layers:

1. **Main** — OS capabilities, windows, IPC, future capture/audio services
2. **Preload** — explicitly exposed safe APIs only
3. **Renderer** — UI only; no Node.js integration

### Next.js web (`apps/web`)

Public marketing experience and future customer account area.

### Next.js admin (`apps/admin`)

Internal administration only. Intentionally separate from `apps/web` even though both use Next.js. They may share `@project/ui` primitives, not business page/layout components.

### Fastify API (`apps/api`)

HTTP API organized by domain modules under `src/modules/` (auth, users, devices, sessions, realtime, ai, profiles, usage, billing, admin). M1 exposes only `GET /health`.

### Worker (`apps/worker`)

Background process boundary for future jobs/queues. M1 starts and logs readiness only.

## Future infrastructure

| Concern             | Milestone notes                                       |
| ------------------- | ----------------------------------------------------- |
| PostgreSQL          | Introduced after M1; accessed through `@project/db`   |
| Redis               | Introduced with local Docker infrastructure (M2+)     |
| Object storage      | S3-compatible storage for later media/document needs  |
| AI provider layer   | Interfaces live in `@project/ai`; providers later     |
| Realtime layer      | Contracts in `@project/realtime`; transport later     |
| Billing abstraction | Concepts in `@project/billing`; Stripe at project end |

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
