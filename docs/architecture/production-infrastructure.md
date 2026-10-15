# Production infrastructure (M55)

Production deployment foundation for the Interview AI Assistant monorepo. Distinct from local development Compose (`docker-compose.yml`), M56 integration testing, [M58 launch readiness](../development/launch-readiness.md), and [M62 public cutover](../operations/m62-cutover-checklist.md).

## Topology

| Service | Role | Public ingress |
| --- | --- | --- |
| `web` | Next.js customer app (standalone) | Yes (host port / future proxy) |
| `admin` | Next.js administrator UI (standalone) | Yes (restrict at edge in M62) |
| `api` | Fastify API + realtime | Yes |
| `worker` | BullMQ processors (usage, email, privacy) | No |
| `postgres` | Self-managed PostgreSQL 16 (optional vs managed) | No (expose only) |
| `redis` | Redis 7 with AOF + password | No (expose only) |
| `migrate` | One-shot Drizzle migrator (Compose profile) | No |

Desktop (Electron) is **not** containerized; packaged clients point at the production API via existing `DESKTOP_*` configuration (M48/M62).

Networks:

- `prod-internal` — API, worker, Postgres, Redis
- `prod-edge` — web, admin, API (browser-facing)

Postgres and Redis are not published to the host in the production Compose file.

## Artifacts

| Path | Purpose |
| --- | --- |
| `docker-compose.production.yml` | Production service topology |
| `infrastructure/docker/Dockerfile.*` | API, worker, web, admin, migrate images |
| `.env.production.example` | Redacted production env contract |
| `infrastructure/ops/backup-postgres.mjs` | Logical DB backup |
| `infrastructure/ops/restore-postgres.mjs` | Isolated restore |
| `infrastructure/ops/compose-config-check.mjs` | Compose syntax validation |
| `infrastructure/ops/validate-production-config.mjs` | Production guard validation |
| `infrastructure/docker/production/Caddyfile.template` | Optional TLS proxy template (inactive until M62) |

## Configuration and secrets

- Server secrets stay in untracked env files (`PROD_ENV_FILE=.env.production`).
- Never put secrets in `NEXT_PUBLIC_*`, image build args (except public API origin), or Git.
- Production startup applies `assertProductionRuntimeGuards` (no loopback DB/Redis/auth URLs unless `PRODUCTION_ALLOW_LOOPBACK=true`, no development placeholders, no `QUEUE_PREFIX` containing `development`).
- Auth already requires email verification + delivery in production (`@project/config`).
- API defaults to `API_HOST=0.0.0.0` in production for container networking.

## Database migrations

Migrations remain explicit and one-shot (not run by every API replica on boot):

```bash
# After filling .env.production
pnpm prod:migrate
# equivalent:
docker compose -f docker-compose.production.yml --env-file .env.production --profile migrate run --rm migrate
```

Host-based alternative: `DATABASE_URL=… pnpm db:migrate`.

## Backups and restore

```bash
# Host pg_dump
DATABASE_URL=postgresql://… pnpm prod:backup

# Docker exec against a running Postgres container
BACKUP_MODE=docker POSTGRES_DB=… POSTGRES_USER=… \
  node infrastructure/ops/backup-postgres.mjs --out infrastructure/ops/backups --container <name>

# Restore only into disposable DB names (*_restore / *_test / …)
node infrastructure/ops/restore-postgres.mjs \
  --file infrastructure/ops/backups/postgres-….dump \
  --database-url postgresql://…/conversational_tool_restore \
  --confirm RESTORE
```

Backups are local artifacts under `infrastructure/ops/backups/` (gitignored). Remote backup replication is operator-owned and unverified in M55.

Redis AOF persists queue/job state used by BullMQ. A Redis restart may drop in-flight jobs; workers recover via BullMQ retry/idempotency. Application-authoritative data lives in PostgreSQL.

## Operator commands

```bash
pnpm prod:compose:config          # validate Compose rendering
pnpm --filter @project/config build
# after creating .env.production with real secrets:
pnpm prod:config:check
pnpm prod:images:build            # requires .env.production for build args
pnpm prod:migrate
docker compose -f docker-compose.production.yml --env-file .env.production up -d
```

Development workflow (`pnpm infra:up`, host apps) is unchanged.

## Health

- API: `GET /health/live`, `GET /health/ready` (Postgres + Redis) — existing M51 routes
- Web/admin: HTTP GET `/`
- Worker: process healthcheck only (no HTTP surface)

## CI

Workflow `.github/workflows/production-infrastructure.yml` validates Compose config and builds images on `workflow_dispatch` (not an automatic public deploy).

## Postponed to M62

- Real production domain / DNS / traffic cutover
- Final TLS certificate activation
- Authenticode acquisition/signing
- Live Stripe configuration
- Optional remote alert webhook

## Limitations

- Image builds require Docker and a multi-minute monorepo build.
- Managed Postgres/Redis are supported by pointing `DATABASE_URL` / `REDIS_URL` at those services and omitting self-managed containers (operator Compose override).
- Host `*.tsbuildinfo` / `dist` must not be relied on inside image builds (excluded via `.dockerignore`).
- No claim of live cloud provisioning, remote backup durability, or public launch from M55 alone.
- Backup restore was not executed against a live database in M55 validation; scripts and safety checks are in place.
- Locally validated image builds in M55: `Dockerfile.migrate` and `Dockerfile.api`. Worker/web/admin Dockerfiles follow the same pattern; full multi-image CI build is `workflow_dispatch` only.
