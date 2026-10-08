# Redis and queues

## Roles

| Store      | Role                                                              |
| ---------- | ----------------------------------------------------------------- |
| PostgreSQL | Source of truth for permanent product records                     |
| Redis      | Queue state, short-lived cache (future), temporary locks (future) |

Redis is **not** the source of truth for users, workspaces, subscriptions, or usage records.

## Package boundaries

```text
@project/config     typed REDIS_*/QUEUE_*/WORKER_* configuration
        ↑
@project/redis      ioredis client factory, health, lifecycle
        ↑
@project/queue      BullMQ queues, job contracts, processors, worker runtime
        ↑
apps/api            producer (enqueue via queue service)
apps/worker         consumer (process via processor registry)
```

- `@project/types` remains infrastructure-independent.
- `@project/ui` must not depend on Redis or queue packages.
- Application modules must not instantiate `new Queue(...)` or raw Redis clients.

## Connection purposes

| Purpose          | Use                                     | Retry posture                   |
| ---------------- | --------------------------------------- | ------------------------------- |
| `GENERAL`        | API health / short Redis ops            | Bounded                         |
| `QUEUE_PRODUCER` | Enqueue jobs from API                   | Fail quickly — do not hang HTTP |
| `WORKER`         | Long-lived BullMQ workers / QueueEvents | Persist and reconnect           |

Do not set ioredis `keyPrefix` on BullMQ connections. Queue namespacing uses BullMQ `prefix` (`QUEUE_PREFIX` / `QUEUE_TEST_PREFIX`).

## Producer / consumer separation

```text
API route → API queue service → @project/queue → BullMQ → Redis
Worker runtime → @project/queue → processor registry → job processor
```

The API never processes background jobs inline when Redis is unavailable.

## Jobs

M4 ships one infrastructure queue (`system`) and one diagnostic job (`system.ping`).

Job contracts live in `@project/queue` with:

- typed payloads
- Zod validation (`@project/validation` / Zod)
- retry / backoff / timeout / retention defaults
- allowlisted processors only

Unknown job names do not execute arbitrary code. Payloads cannot specify module paths.

## Delivery semantics

Treat execution as **at-least-once** unless a later subsystem documents stronger guarantees for a specific operation.

- Retries use finite attempts and exponential backoff.
- Stalled workers may cause recovery/retry per BullMQ.
- Processors must tolerate retries (design for idempotency).

## Result strategies (future)

Jobs may choose fire-and-forget, persisted results, events, polling, or realtime progress. M4 only validates results inside tests/`pnpm queue:test`.

## Worker lifecycle

`STARTING` → `READY` → `DRAINING` → `STOPPED` (or `ERROR`)

Graceful shutdown stops accepting work, drains in-flight jobs within `WORKER_SHUTDOWN_TIMEOUT_MS`, then closes BullMQ and Redis connections.

## Extending with a new job

1. Define domain job contract + schema.
2. Add queue only if justified.
3. Register processor (allowlist).
4. Define retry, timeout, retention, idempotency.
5. Add integration tests + observability metadata.
6. Document failure behavior.

Do not create `new Queue("random")` inside feature modules.

## Future domains (not implemented in M4)

usage, analytics, notifications, email, billing, privacy cleanup, reports, AI async jobs — each lands with its own milestone.
