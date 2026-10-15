# Local development

## Requirements

- Node.js version from `.nvmrc` (currently `24.12`)
- pnpm version pinned in root `package.json` (`packageManager`)
- Docker Desktop (for PostgreSQL and Redis infrastructure)

## Recommended workflow

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Configure environment:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Start Docker infrastructure:

   ```bash
   pnpm infra:up
   ```

4. Verify infrastructure health:

   ```bash
   pnpm infra:health
   ```

5. Apply database migrations:

   ```bash
   pnpm db:check
   pnpm db:migrate
   ```

6. Verify Redis:

   ```bash
   pnpm redis:health
   ```

7. Start application processes (includes API + worker):

   ```bash
   pnpm dev
   ```

Applications run on the host. PostgreSQL/Redis run in Docker. The API uses PostgreSQL (`@project/db`) and Redis/queues (`@project/redis`, `@project/queue`). The worker consumes BullMQ jobs and does not need PostgreSQL for `system.ping`.

## Infrastructure commands

| Command                   | Purpose                                       |
| ------------------------- | --------------------------------------------- |
| `pnpm infra:up`           | Start Postgres + Redis                        |
| `pnpm infra:down`         | Stop containers (volumes kept)                |
| `pnpm infra:restart`      | Restart cleanly                               |
| `pnpm infra:status`       | Container status                              |
| `pnpm infra:logs`         | Recent logs                                   |
| `pnpm infra:health`       | Full readiness checks                         |
| `pnpm infra:persist-test` | Volume persistence validation                 |
| `pnpm infra:reset`        | Destroy local volumes (explicit confirmation) |

Details: [infrastructure/docker/README.md](../../infrastructure/docker/README.md).

Integration tests (isolated `*_test` Postgres + Redis queues, deterministic AI/email fixtures): [integration-testing.md](./integration-testing.md). Run with `pnpm test:integration` after `pnpm infra:health`.

End-to-end UI journeys (Playwright web/admin + optional Electron): [end-to-end-qa.md](./end-to-end-qa.md). Run with `pnpm test:e2e` (and `pnpm test:e2e:desktop` on Windows).

Production deployment topology (separate from local infra): [production-infrastructure.md](../architecture/production-infrastructure.md).

## Start apps individually

| Command                              | Default                                         |
| ------------------------------------ | ----------------------------------------------- |
| `pnpm --filter @project/web dev`     | http://localhost:3000                           |
| `pnpm --filter @project/api dev`     | http://localhost:3001                           |
| `pnpm --filter @project/admin dev`   | http://localhost:3002                           |
| `pnpm --filter @project/worker dev`  | process log only                                |
| `pnpm --filter @project/desktop dev` | Electron floating shell (API required for auth) |

### API health check

```powershell
Invoke-RestMethod http://127.0.0.1:3001/health/live
Invoke-RestMethod http://127.0.0.1:3001/health/ready
Invoke-RestMethod http://127.0.0.1:3001/health
```

Expected readiness shape:

```json
{
  "status": "ok",
  "service": "api",
  "environment": "development",
  "dependencies": {
    "database": "ok",
    "redis": "ok"
  }
}
```

OpenAPI (development): http://127.0.0.1:3001/documentation  
Auth endpoints: `/api/v1/auth/*` (see [authentication-development.md](./authentication-development.md))  
API tests (no listen port): `pnpm api:test`  
Details: [api-development.md](./api-development.md).

### Redis / queue checks

```bash
pnpm redis:health
pnpm queue:test
pnpm worker:dev
```

See [redis-development.md](./redis-development.md).

## Host vs container URLs

| Context                           | PostgreSQL       | Redis            |
| --------------------------------- | ---------------- | ---------------- |
| Host apps (current)               | `localhost:5432` | `localhost:6379` |
| Future containers on `saas-local` | `postgres:5432`  | `redis:6379`     |

## Quality gates

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

Unit/architecture tests may not need infrastructure. Redis/queue integration tests and API health tests require Docker Redis (and PostgreSQL for DB-backed checks).

## Environment ownership

| Variable                            | Owner        | Client-safe?                                            |
| ----------------------------------- | ------------ | ------------------------------------------------------- |
| `POSTGRES_*`                        | Docker infra | No                                                      |
| `DATABASE_URL`                      | api, worker  | No                                                      |
| `REDIS_URL`                         | api, worker  | No                                                      |
| `QUEUE_PREFIX`                      | api, worker  | No                                                      |
| `QUEUE_TEST_PREFIX`                 | tests        | No                                                      |
| `WORKER_CONCURRENCY`                | worker       | No                                                      |
| `BETTER_AUTH_SECRET`                | api          | No                                                      |
| `BETTER_AUTH_URL`                   | api          | No                                                      |
| `AUTH_TRUSTED_ORIGINS`              | api          | No                                                      |
| `DESKTOP_API_URL`                   | desktop main | No (main)                                               |
| `DESKTOP_WEB_URL`                   | desktop main | No (main)                                               |
| `DESKTOP_AUTH_ORIGIN`               | desktop main | No (main)                                               |
| `OPENAI_API_KEY`                    | api, worker  | No (root `.env`; M14 transcription + M15 assistance)    |
| `OPENAI_MODEL`                      | api          | No (M15 Responses API text model; default gpt-4.1-nano) |
| `AI_TEXT_PROVIDER`                  | api          | No (M16; only `openai` registered; default openai)      |
| `ASSISTANCE_ENABLED`                | api          | No (M15 conversation assistance)                        |
| `TRANSCRIPTION_COMMIT_SILENCE_MS`   | api          | No (M14 speech-end; default 1000)                       |
| `ASSISTANCE_CONTINUATION_WINDOW_MS` | api          | No (incomplete-turn wait; default 2000)                 |
| `GEMINI_API_KEY`                    | api, worker  | No                                                      |
| `PADDLE_ENVIRONMENT`                | api          | No (`sandbox` default; `production` loads live secrets but checkout stays off until M62) |
| `PADDLE_API_KEY`                    | api          | No                                                      |
| `PADDLE_WEBHOOK_SECRET`             | api          | No                                                      |
| `PADDLE_CLIENT_TOKEN`               | api          | No (returned to authenticated clients for Paddle.js)    |
| `PADDLE_PRICE_ID_PRO`               | api          | No                                                      |
| `PADDLE_ALLOW_LIVE_CHECKOUT`        | api          | No (M62; insufficient alone)                            |
| `PADDLE_PRODUCTION_BILLING_APPROVED`| api          | No (M62 attestation of M61 approval)                    |
| `PADDLE_LIVE_*`                     | validation   | No (M61 live read-only probes; never substitutes sandbox) |
| `S3_*`                              | api, worker  | No                                                      |
| `NEXT_PUBLIC_API_BASE_URL`          | web, admin   | Yes                                                     |

Never expose server-only secrets to Next.js client bundles or Electron renderer code. Desktop auth configuration stays in the Electron main process — see [desktop-development.md](./desktop-development.md).

## Launch readiness validation (M58)

After infrastructure is healthy:

```bash
pnpm release:validate:quick
# or
pnpm release:validate:full
```

See [launch-readiness.md](./launch-readiness.md).

### Windows Next.js standalone builds

`apps/web` and `apps/admin` use `scripts/run-next-build.mjs`, which on Windows preloads a junction fallback when `fs.symlink` returns `EPERM` (Developer Mode off). Standalone output remains required for M55 images. Prefer enabling Windows Developer Mode when possible; the shim is the supported local workaround and matches Next.js 16.1.1 junction behavior.
