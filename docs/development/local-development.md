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

6. Start application processes:

   ```bash
   pnpm dev
   ```

Applications run on the host. PostgreSQL/Redis run in Docker. The API uses PostgreSQL through `@project/db` (M3). Redis application integration begins in M4.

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

## Start apps individually

| Command                              | Default               |
| ------------------------------------ | --------------------- |
| `pnpm --filter @project/web dev`     | http://localhost:3000 |
| `pnpm --filter @project/api dev`     | http://localhost:3001 |
| `pnpm --filter @project/admin dev`   | http://localhost:3002 |
| `pnpm --filter @project/worker dev`  | process log only      |
| `pnpm --filter @project/desktop dev` | Electron window       |

### API health check

```powershell
Invoke-RestMethod http://localhost:3001/health
```

Expected shape:

```json
{
  "status": "ok",
  "service": "api",
  "environment": "development"
}
```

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

These commands do **not** require PostgreSQL or Redis.

## Environment ownership

| Variable                   | Owner        | Client-safe? |
| -------------------------- | ------------ | ------------ |
| `POSTGRES_*`               | Docker infra | No           |
| `DATABASE_URL`             | api, worker  | No           |
| `REDIS_URL`                | api, worker  | No           |
| `AUTH_SECRET`              | api          | No           |
| `OPENAI_API_KEY`           | api, worker  | No           |
| `GEMINI_API_KEY`           | api, worker  | No           |
| `STRIPE_SECRET_KEY`        | api          | No           |
| `STRIPE_WEBHOOK_SECRET`    | api          | No           |
| `S3_*`                     | api, worker  | No           |
| `NEXT_PUBLIC_API_BASE_URL` | web, admin   | Yes          |

Never expose server-only secrets to Next.js client bundles or Electron renderer code.
