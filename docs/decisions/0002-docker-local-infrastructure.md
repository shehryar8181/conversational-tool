# 0002 — Docker Compose for local infrastructure

## Status

Accepted (M2)

## Context

Developers and AI agents need PostgreSQL and Redis without installing and configuring database servers on each host machine. Application processes still run on the host for a fast edit/reload loop.

## Decision

Use Docker Compose at the repository root (`docker-compose.yml`) to run local development infrastructure:

- PostgreSQL (pinned image)
- Redis (pinned image)
- Named volumes for persistence
- Dedicated `saas-local` network
- Health checks and `pnpm infra:*` management scripts

Applications (Electron, Next.js web/admin, Fastify API, worker) are **not** containerized in M2.

## Rationale

- Reproducible local environments
- Easy onboarding (clone → `.env` → `pnpm infra:up`)
- Isolated dependencies with predictable versions
- Persistent development data across restarts
- Simple Windows development workflow via Docker Desktop + Node scripts

## Consequences

- Docker Desktop is required for infrastructure starting in M2
- Host apps connect via `localhost`; future containers use service DNS names
- Application database schema remains deferred to M3
- Redis application integration remains deferred to M4
- Standard CI lint/typecheck/test/build does not require Docker
