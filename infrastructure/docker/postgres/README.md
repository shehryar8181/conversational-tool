# PostgreSQL (local development)

Authoritative Compose definition: repository root `docker-compose.yml`.

- Image: `postgres:16.10-alpine` (pinned)
- Host port: `5432` (override with `POSTGRES_PORT`)
- Volume: `postgres-data` → `/var/lib/postgresql/data`
- Network: `saas-local`
- Application schema/migrations: **M3** (not this milestone)

Credentials come from `.env` / Compose environment variables. Development-only — never reuse in production.
