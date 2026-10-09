# Dependency rules

## Allowed direction

```text
apps/*
  ↓
packages/*
```

Applications may depend on shared packages.

Shared packages must **not** depend on applications.

## Redis / queue direction (M4)

```text
@project/redis
  ↓
@project/config

@project/queue
  ↓
@project/redis
  ↓
@project/config
  ↓
@project/types

apps/api
  ↓
@project/queue
  ↓
@project/redis

apps/worker
  ↓
@project/queue
  ↓
@project/redis
```

## Examples

Allowed:

- `apps/api` → `@project/types`
- `apps/api` → `@project/validation`
- `apps/api` → `@project/config`
- `apps/api` → `@project/db`
- `apps/api` → `@project/redis`
- `apps/api` → `@project/queue`
- `apps/worker` → `@project/queue`
- `apps/worker` → `@project/redis`
- `apps/web` → `@project/ui`
- `@project/db` → `@project/config`
- `@project/db` → `@project/types`
- `@project/redis` → `@project/config`
- `@project/queue` → `@project/redis`

Not allowed:

- `@project/types` → `apps/api`
- `@project/types` → `@project/db`
- `@project/types` → `@project/redis`
- `@project/ui` → `@project/db`
- `@project/ui` → `@project/redis`
- `@project/ui` → `@project/queue`
- `@project/ai` → `apps/desktop`
- `@project/db` → `apps/api`
- `@project/redis` → `apps/api`
- `@project/queue` → `apps/worker`

## API package rules (M5)

- `apps/api` may depend on `@project/types`, `@project/validation`, `@project/config`, `@project/db`, `@project/redis`, `@project/queue`, `@project/telemetry`.
- `@project/db`, `@project/queue`, and `@project/redis` must not import Fastify.
- `@project/validation` must not import database clients.
- `@project/types` must not import Fastify, React/Next.js, or database clients.
- Shared packages must not depend on `apps/api`.

## Authentication direction (M6)

```text
apps/api
  ↓
@project/auth
  ↓
@project/db
  ↓
@project/config
```

- `@project/auth` may depend on `@project/db`, `@project/config`, `@project/types`.
- `@project/auth` must not depend on `apps/*`, `@project/ui`, or browser bundles.
- `@project/db` must not import `@project/auth` (no cycles).
- Web/admin/desktop must not import server auth secrets or database clients.
- Do not initialize a second Better Auth server outside `@project/auth` / `apps/api`.

## UI package direction (M10)

```text
apps/web
  ↓
@project/ui

apps/admin
  ↓
@project/ui

apps/desktop (renderer only)
  ↓
@project/ui
```

- `@project/ui` may depend on React, Radix/shadcn primitives, Lucide, and class utilities.
- `@project/ui` must not depend on `apps/*`, `@project/db`, `@project/auth` server entry points, `@project/redis`, `@project/queue`, or worker modules.
- Do not import Next.js navigation or Electron main/preload APIs into `@project/ui`.
- Do not install Bootstrap or a competing component framework alongside Tailwind/shadcn.

## Desktop direction (M11)

```text
apps/desktop main
  ↓
Electron native APIs + local main-process services

apps/desktop preload
  ↓
contextBridge desktopAPI (allowlisted IPC)

apps/desktop renderer
  ↓
React + Tailwind/shadcn + @project/ui
  ↓
optional @project/telemetry (presentation-safe logging only via main)
```

- Desktop may depend on `@project/ui`, `@project/telemetry`, `@project/realtime`, and local shared types/validation inside `apps/desktop`.
- Desktop must not depend on `@project/db`, `@project/redis`, `@project/queue`, or server-only `@project/auth`.
- `@project/realtime` may depend on Zod only; it must not import Electron, Fastify, React, or `@project/db`.
- The renderer must not import Electron main modules, Node filesystem APIs, or unrestricted IPC helpers.
- `@project/ui` must not import Electron main/preload or `apps/desktop` internals.

## AI provider direction (M16)

```text
apps/api
  ↓
@project/ai (TextModelProvider + LiveTranscriptionProvider)
  ↓
provider adapters (OpenAI SDK / Realtime WebSocket)
```

- Application feature code depends on `@project/ai` contracts, not OpenAI SDK types.
- Provider selection and credentials stay in server config / API wiring.
- Desktop/web/admin must not import privileged AI clients or provider credentials.
- `@project/ai` must not depend on `apps/*`, Electron, React, or Fastify application modules.
- Text generation and realtime transcription remain separate capability interfaces.

## Package-to-package rules

- Prefer depending on lower-level contracts (`@project/types`) from higher-level packages.
- Avoid circular dependencies among shared packages.
- `@project/types` must remain free of infrastructure and framework imports.
- Only `@project/config` (and app-local config modules that call it) may read `process.env`.
- Web/admin/desktop must not connect directly to PostgreSQL or Redis.
- Browser clients never talk to Redis.
- Electron never talks directly to Redis.
- Do not put Redis/queue logic into `@project/config`.

## Configuration dependency matrix

| Surface        | PostgreSQL      | Redis        |
| -------------- | --------------- | ------------ |
| API            | Required        | Required     |
| Worker         | Not for M4 ping | Required     |
| Web            | Not directly    | Not directly |
| Admin          | Not directly    | Not directly |
| Desktop        | Not directly    | Not directly |
| Browser client | Never           | Never        |

## Enforcement

Architecture tests under `tests/architecture` verify:

- required apps/packages exist
- packages do not depend on apps
- no circular shared-package dependency graph
- forbidden lockfiles are absent
