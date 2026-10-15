# Deployment (M55)

Production infrastructure for Interview AI Assistant. This is **not** public launch (M62).

## Quick reference

| Concern | Location |
| --- | --- |
| Architecture & topology | [docs/architecture/production-infrastructure.md](../../docs/architecture/production-infrastructure.md) |
| Production Compose | [docker-compose.production.yml](../../docker-compose.production.yml) |
| Env contract | [.env.production.example](../../.env.production.example) |
| Local/dev Postgres+Redis only | [docker-compose.yml](../../docker-compose.yml) |
| Backup / restore | [infrastructure/ops](../ops) |

## First-time production rehearsal (local Docker)

1. Copy `.env.production.example` → `.env.production` and replace every placeholder with real secrets.
2. Set public origins you actually control (do not invent DNS cutover). For loopback-only rehearsal set `PRODUCTION_ALLOW_LOOPBACK=true` and loopback URLs deliberately.
3. Validate:

```bash
pnpm prod:compose:config
pnpm --filter @project/config build
# with a filled .env.production:
node infrastructure/ops/validate-production-config.mjs --env-file .env.production
```

4. Build images and migrate:

```bash
set PROD_ENV_FILE=.env.production
pnpm prod:images:build
pnpm prod:migrate
docker compose -f docker-compose.production.yml --env-file .env.production up -d
```

5. Check `http://127.0.0.1:3001/health/ready` (rehearsal only).

## Migration ordering

1. Ensure Postgres is healthy.
2. Run the `migrate` profile **once** per release (not from every API replica).
3. Start/roll API and worker.
4. Start web/admin (or rebuild if `NEXT_PUBLIC_API_URL` changed).

## Rollback boundaries

- Application images can be rolled back independently of Postgres data.
- Schema rollback is **not** automatic; prefer forward migrations. Restoring a backup is a deliberate, destructive operation on an isolated target first.
- Redis job state may be incomplete after restart; authoritative business data is PostgreSQL.

## Launch readiness (M58)

Use the monorepo gate before production rehearsal:

```bash
pnpm release:candidate
pnpm release:validate:quick
```

See [docs/development/launch-readiness.md](../../docs/development/launch-readiness.md) and [docs/operations/incident-runbook.md](../../docs/operations/incident-runbook.md).

## Explicitly out of scope here

Domain/DNS/TLS activation, Authenticode, live Stripe, remote alert webhooks, and final public cutover remain **M62** ([checklist](../../docs/operations/m62-cutover-checklist.md)).
