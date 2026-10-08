# Redis development

## Docker dependency

Redis runs in the M2 Docker Compose stack (`redis:7.4.2-alpine` on port `6379`).

```bash
pnpm infra:up
pnpm infra:health
pnpm redis:health
```

Do not start Redis from `pnpm dev`. Infrastructure remains an explicit action.

## Connection

Host apps use:

```text
REDIS_URL=redis://localhost:6379
```

Never log `REDIS_URL` (it may contain credentials in other environments).

## Commands

| Command             | Purpose                                           |
| ------------------- | ------------------------------------------------- |
| `pnpm redis:health` | PING-based Redis health check                     |
| `pnpm queue:test`   | Enqueue/process `system.ping` end-to-end and exit |
| `pnpm worker:dev`   | Start the worker process                          |

## Full local workflow

```bash
pnpm install
pnpm infra:up
pnpm infra:health
pnpm db:migrate
pnpm redis:health
pnpm dev
```

`pnpm dev` starts web, admin, api, desktop, and worker. PostgreSQL and Redis stay external.

## Queue smoke test

```bash
pnpm queue:test
```

This starts an ephemeral worker, enqueues `system.ping`, waits for the result, cleans up namespaced jobs, and exits non-zero on failure.

## Worker startup

```bash
pnpm worker:dev
```

Expect logs including `state=READY`. Worker readiness means configuration is valid, Redis is usable, queue infrastructure is initialized, and processors are registered — not merely that a TCP connection exists.

`system.ping` does **not** require PostgreSQL.

## Troubleshooting

| Symptom                   | Action                                                          |
| ------------------------- | --------------------------------------------------------------- |
| Docker not running        | Start Docker Desktop, then `pnpm infra:up`                      |
| Redis container unhealthy | `pnpm infra:status`, `pnpm infra:logs`                          |
| Redis unavailable         | `pnpm redis:health`                                             |
| Worker not processing     | Confirm worker `READY`, matching `QUEUE_PREFIX`, Redis healthy  |
| API cannot enqueue        | `pnpm redis:health`, verify `REDIS_URL`, check API startup logs |
| Jobs stuck                | Inspect worker state and Redis logs — do **not** run `FLUSHALL` |
| Unknown job error         | Ensure the job is registered in the processor registry          |

Do not use `FLUSHALL` as a default fix. Prefer namespaced cleanup / `QUEUE_TEST_PREFIX` isolation.

## Restart procedure

1. `pnpm infra:up`
2. `pnpm redis:health`
3. `pnpm worker:dev` (or `pnpm dev`)
4. `pnpm queue:test`

After Redis container restart, start the worker again and re-run `pnpm queue:test` to confirm reconnect behavior.
