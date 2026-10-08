# API development

## Prerequisites

```bash
pnpm install
Copy-Item .env.example .env   # PowerShell
pnpm infra:up
pnpm infra:health
pnpm db:migrate
pnpm redis:health
```

## Start the API

```bash
pnpm --filter @project/api dev
# or
pnpm dev   # starts all apps including API + worker
```

Default listen address: `http://127.0.0.1:3001` (`API_HOST` / `API_PORT`).

## Health checks

```powershell
Invoke-RestMethod http://127.0.0.1:3001/health/live
Invoke-RestMethod http://127.0.0.1:3001/health/ready
Invoke-RestMethod http://127.0.0.1:3001/health
```

## OpenAPI

With docs enabled (default in development):

- UI: http://127.0.0.1:3001/documentation
- JSON: http://127.0.0.1:3001/documentation/json

Disable in production via `API_DOCS_ENABLED=false` (default when `NODE_ENV=production`).

## Tests

HTTP tests use Fastify injection — no listening port required.

```bash
pnpm api:test
# or
pnpm --filter @project/api test
```

## Adding a route (future milestones)

1. Add Zod schemas for input/output.
2. Add a thin route handler under `routes/v1` or `modules/<domain>`.
3. Put use-case logic in a service.
4. Throw `ApiError` for expected failures.
5. Register the route explicitly in `register-routes.ts` (or a domain registrar it calls).
6. Document via Fastify route `schema`.
7. Add unit/integration tests.

## Logging / privacy

Do not log request bodies, transcripts, screenshots, or secrets. Sensitive headers are redacted.

## Troubleshooting

| Symptom                   | Action                                                    |
| ------------------------- | --------------------------------------------------------- |
| Startup fails on DB/Redis | `pnpm infra:up`, `pnpm infra:health`, `pnpm redis:health` |
| Readiness 503             | Check PostgreSQL and Redis; liveness should still be 200  |
| CORS blocked in browser   | Add origin to `API_CORS_ORIGINS` (comma-separated)        |
| Docs UI missing           | Ensure non-production or `API_DOCS_ENABLED=true`          |
| Body too large            | Raise `API_BODY_LIMIT_BYTES` only with justification      |
