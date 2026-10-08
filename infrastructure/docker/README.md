# Local Docker infrastructure

## 1. Purpose

Provide a reproducible local PostgreSQL and Redis environment for development. Applications continue to run on the host; Docker is the infrastructure layer only.

## 2. Services

| Service    | Image                   | Container name  |
| ---------- | ----------------------- | --------------- |
| PostgreSQL | `postgres:16.10-alpine` | `saas-postgres` |
| Redis      | `redis:7.4.2-alpine`    | `saas-redis`    |

Authoritative Compose file: repository root [`docker-compose.yml`](../../docker-compose.yml).

## 3. Ports

| Service    | Host port | Container port | Override variable |
| ---------- | --------- | -------------- | ----------------- |
| PostgreSQL | `5432`    | `5432`         | `POSTGRES_PORT`   |
| Redis      | `6379`    | `6379`         | `REDIS_PORT`      |

## 4. Volumes

| Volume          | Mount                      | Purpose                          |
| --------------- | -------------------------- | -------------------------------- |
| `postgres-data` | `/var/lib/postgresql/data` | Persist PostgreSQL data          |
| `redis-data`    | `/data`                    | Persist Redis AOF/RDB local data |

Volumes are **not** removed by `pnpm infra:down`. Only `pnpm infra:reset` deletes them.

## 5. Network

Dedicated bridge network: `saas-local`.

Container-to-container hostnames:

- `postgres`
- `redis`

Do not use `localhost` or `host.docker.internal` for container-to-container traffic.

## 6. Environment variables

Copy root `.env.example` to `.env` before starting.

| Variable            | Purpose                                | Overridable |
| ------------------- | -------------------------------------- | ----------- |
| `POSTGRES_DB`       | Database name                          | Yes         |
| `POSTGRES_USER`     | Database user                          | Yes         |
| `POSTGRES_PASSWORD` | Development-only password              | Yes         |
| `POSTGRES_PORT`     | Host port mapping for PostgreSQL       | Yes         |
| `REDIS_PORT`        | Host port mapping for Redis            | Yes         |
| `DATABASE_URL`      | Host-app connection string (localhost) | Yes         |
| `REDIS_URL`         | Host-app Redis URL (localhost)         | Yes         |

Compose reads these from the environment / `.env`. Defaults exist for local bootstrapping only.

## 7. Startup commands

```bash
pnpm infra:up
pnpm infra:status
pnpm infra:health
pnpm infra:logs
pnpm infra:down
pnpm infra:restart
pnpm infra:reset
pnpm infra:persist-test
```

Equivalent Compose CLI:

```bash
docker compose up -d
docker compose down
docker compose ps
docker compose logs
```

## 8. Health checks

Both services use Docker health checks:

- PostgreSQL: `pg_isready` (accepting connections)
- Redis: `redis-cli ping`

`pnpm infra:health` also verifies host port reachability and URL shape for local host apps.

## 9. Persistence

Named volumes survive `pnpm infra:down` and container recreation.

Validate with:

```bash
pnpm infra:persist-test
```

Procedure:

1. Start healthy infrastructure
2. Write temporary PostgreSQL marker table / Redis key
3. Stop containers (`down`, volumes kept)
4. Start again
5. Confirm markers remain
6. Delete temporary markers

This does **not** create application schema.

## 10. Reset procedure

```bash
pnpm infra:reset
```

Warns: **This will permanently delete local PostgreSQL and Redis development data.**

Requires typing `RESET`, or set `INFRA_RESET_CONFIRM=yes` for non-interactive intentional use.

Then recreate:

```bash
pnpm infra:up
pnpm infra:health
```

## 11. Troubleshooting

| Symptom                        | Likely cause                     | Action                                              |
| ------------------------------ | -------------------------------- | --------------------------------------------------- |
| Docker not available           | Docker Desktop stopped           | Start Docker Desktop, retry `pnpm infra:up`         |
| Compose unavailable            | Outdated Docker Desktop          | Update Docker Desktop                               |
| Port 5432 / 6379 busy          | Another local service            | Stop the other process or change `*_PORT` in `.env` |
| Container exists but unhealthy | Bad credentials / corrupt volume | `pnpm infra:logs`, then consider `pnpm infra:reset` |
| `.env` missing                 | Example not copied               | `Copy-Item .env.example .env`                       |
| Invalid credentials            | Mismatch between URL and Compose | Align `DATABASE_URL` with `POSTGRES_*` values       |

## 12. Host vs container connection rules

| Caller                            | PostgreSQL host:port | Redis host:port  |
| --------------------------------- | -------------------- | ---------------- |
| Host apps (current M2 default)    | `localhost:5432`     | `localhost:6379` |
| Future containers on `saas-local` | `postgres:5432`      | `redis:6379`     |

M2 does not auto-detect these in application code. Document and configure URLs intentionally.
