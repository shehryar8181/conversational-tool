# Local development

## Requirements

- Node.js version from `.nvmrc` (currently `24.12`)
- pnpm version pinned in root `package.json` (`packageManager`)

## First-time setup

```bash
pnpm install
```

Copy environment examples if needed:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
```

M1 runs with Node.js + pnpm only. PostgreSQL, Redis, AI keys, and Stripe are not required.

## Start everything

```bash
pnpm dev
```

## Start individually

| Command                              | Default               |
| ------------------------------------ | --------------------- |
| `pnpm --filter @project/web dev`     | http://localhost:3000 |
| `pnpm --filter @project/api dev`     | http://localhost:3001 |
| `pnpm --filter @project/admin dev`   | http://localhost:3002 |
| `pnpm --filter @project/worker dev`  | process log only      |
| `pnpm --filter @project/desktop dev` | Electron window       |

### API health check

```bash
curl http://localhost:3001/health
```

PowerShell:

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

## Quality gates

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

## Environment ownership

| Variable                   | Owner       | Client-safe? |
| -------------------------- | ----------- | ------------ |
| `DATABASE_URL`             | api, worker | No           |
| `REDIS_URL`                | api, worker | No           |
| `AUTH_SECRET`              | api         | No           |
| `OPENAI_API_KEY`           | api, worker | No           |
| `GEMINI_API_KEY`           | api, worker | No           |
| `STRIPE_SECRET_KEY`        | api         | No           |
| `STRIPE_WEBHOOK_SECRET`    | api         | No           |
| `S3_*`                     | api, worker | No           |
| `NEXT_PUBLIC_API_BASE_URL` | web, admin  | Yes          |

Never expose server-only secrets to Next.js client bundles or Electron renderer code.

## Docker

Docker-based local infrastructure arrives in M2. `infrastructure/docker` is reserved for that work.
