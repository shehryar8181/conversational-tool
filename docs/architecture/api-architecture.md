# API architecture

## Overview

`apps/api` is the Fastify HTTP application. It is a producer for background jobs and a consumer of PostgreSQL/Redis through shared packages. Product features are added as domain modules under a versioned prefix.

## Bootstrap

| Function                      | Responsibility                                        |
| ----------------------------- | ----------------------------------------------------- |
| `buildApp()`                  | Construct Fastify, plugins, routes — no listen        |
| `startServer()` (`server.ts`) | Validate config, init deps, listen, graceful shutdown |

Application construction is testable with Fastify `inject()` without binding a TCP port.

## Application context

`app.appContext` exposes:

- typed `ApiConfig`
- database handle
- Redis service
- queue service
- health service
- logger

Routes must not create infrastructure clients. Tests may supply stubs.

## Route registration

Routes are registered explicitly in `bootstrap/register-routes.ts`:

1. Unversioned health: `/health`, `/health/live`, `/health/ready`
2. Versioned API: `/api/v1/*`
3. Development-only infrastructure diagnostics

No filesystem scanning or dynamic imports based on request input.

## Versioning

Future customer-facing routes live under `/api/v1`.

Health and documentation endpoints remain unversioned.

## Response conventions

- Health endpoints keep their dedicated machine-readable shapes (M4-compatible).
- Future versioned resources should prefer `{ "data": ... }` and collections `{ "data": [], "meta": ... }`.

## Error contract

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request is invalid.",
    "requestId": "..."
  }
}
```

Codes include reserved values for later auth/rate-limit milestones. Mapping lives in `errors/error-codes.ts`. Unexpected production failures return `INTERNAL_ERROR` without stack traces.

## Validation

HTTP input → Zod (`parseRequest`) → application service → repository/infrastructure.

Shared contracts belong in `@project/validation` when reused across apps. Endpoint-local schemas stay near the route.

## Dependencies

```text
HTTP route → application service → @project/db | @project/queue | @project/redis
```

## Health semantics

| Endpoint        | Meaning                                            |
| --------------- | -------------------------------------------------- |
| `/health/live`  | Process can respond (no dependency checks)         |
| `/health/ready` | PostgreSQL + Redis ready for normal work           |
| `/health`       | Same checks as ready (backward compatible with M4) |

Health routes must not migrate, enqueue jobs, or run expensive queries.

## Request IDs

Every request has a Fastify request ID. Validated `x-request-id` values may be accepted; invalid values are ignored. The ID is returned in `x-request-id` and included in error payloads.

## Logging

Structured logging via Fastify/Pino with redaction for secrets and auth headers. Request bodies are not logged by default.

## OpenAPI

`@fastify/swagger` generates documentation from route schemas.

- JSON: `GET /documentation/json`
- UI: `/documentation` when `API_DOCS_ENABLED` is true (default off in production)

## Future feature modules

```text
modules/<domain>/
  <domain>-routes.ts
  <domain>-schemas.ts
  <domain>-service.ts
  ...
```

Only create files a module needs. Routes stay thin; services own use cases.

## Contract evolution

Prefer additive changes. Breaking changes require explicit versioning. OpenAPI must match implementation. Shared types must not drift across apps.
