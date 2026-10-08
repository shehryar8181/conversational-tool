# 0001 — Monorepo with pnpm, Turborepo, apps, and packages

## Status

Accepted (M1)

## Context

The product spans a desktop app, customer web surface, internal admin panel, API, and background worker. These surfaces share domain types, validation, UI primitives, and configuration patterns, but must keep clear runtime boundaries.

## Decision

Use a single repository with:

- **pnpm workspaces** for dependency management and a single lockfile
- **Turborepo** for task orchestration (`dev`, `build`, `lint`, `typecheck`, `test`)
- **Separate applications** under `apps/` for desktop, web, admin, api, and worker
- **Shared packages** under `packages/` for cross-cutting contracts and primitives

## Consequences

- Teams/agents can evolve one app without restructuring the repo
- Shared types and validation stay consistent across clients and servers
- Dependency direction (`apps → packages`) remains enforceable
- CI can validate the whole workspace from one pipeline
