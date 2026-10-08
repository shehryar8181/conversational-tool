# 0006 — Redis and queue architecture

## Status

Accepted (M4)

## Context

The product needs asynchronous work (usage aggregation, email, billing webhooks, cleanup, AI post-processing, etc.). M2 already provides Redis as a Docker development service. M3 established PostgreSQL as the persistent system of record.

## Decision

1. Use **Redis** as the queue backend and future ephemeral cache/lock store.
2. Use **ioredis** as the sole Node.js Redis client.
3. Use **BullMQ** as the queue/job framework.
4. Own connectivity in `@project/redis` and queue contracts in `@project/queue`.
5. Keep configuration in `@project/config` only.
6. Separate **API producers** from **worker consumers**.
7. Ship only an infrastructure `system` queue and `system.ping` diagnostic job in M4.

## Consequences

- Redis becomes a required backend dependency for API and worker.
- PostgreSQL remains the permanent product database.
- Background jobs are at-least-once by default; processors must be retry-safe.
- Future domains add jobs through the registry — not ad-hoc `new Queue()` calls in feature modules.
- No caching, rate limiting, Pub/Sub realtime, billing, email, or AI jobs in M4.
