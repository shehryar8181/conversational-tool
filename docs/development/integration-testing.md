# Integration testing (M56)

Cross-module integration tests exercise real application boundaries with isolated local PostgreSQL and Redis. They are not browser E2E (M57) and do not call paid AI providers, send real email, or touch production data.

## Prerequisites

- Docker infrastructure healthy: `pnpm infra:up` then `pnpm infra:health`
- Root `.env` copied from `.env.example` (or CI env equivalents)
- Node/pnpm versions from `.nvmrc` / `packageManager`

Required non-secret configuration:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Dev database URL (must not be production) |
| `DATABASE_TEST_URL` | Dedicated `*_test` database (derived as `<db>_test` if unset) |
| `REDIS_URL` | Local Redis only (`assertLocalRedisUrl` refuses remote hosts) |
| `QUEUE_TEST_PREFIX` | Queue namespace for tests (default `project:test`) |
| `BETTER_AUTH_SECRET` | Any ≥32-char test secret (helpers set a default if missing) |

Destructive setup (`ensureMigratedTestDatabase`, `truncateAllTables`) **refuses** database names that do not end in `_test`.

## Isolation

- **PostgreSQL:** migrations apply to `conversational_tool_test` (or `DATABASE_TEST_URL`). Truncate/reset never target non-`*_test` names.
- **Redis/BullMQ:** `createTestQueueEnvironment()` uses `QUEUE_TEST_PREFIX` plus a unique suffix; teardown obliterates only that namespaced system queue (never `FLUSHALL`).
- **External AI/email:** HTTP integration tests inject `FakeAnswerEngine`, `FakeTranslationEngine`, `FakeConversationAssistanceService`, `FakeLiveTranscriptionProvider`, and `FakeEmailSender`. Ordinary suites must not consume API credits or deliver mail.
- **Filesystem:** no writes into Electron user-data directories.

## Commands

Complete M56-oriented integration suite (API + db + redis + queue packages that contain `*.integration.test.ts`):

```bash
pnpm test:integration
```

Focused groups:

```bash
# API HTTP + queue→DB cross-boundary tests
pnpm --filter @project/api test:integration

# Database repositories / privacy lifecycle
pnpm --filter @project/db test:integration

# Redis connectivity
pnpm --filter @project/redis test:integration

# BullMQ worker lifecycle
pnpm --filter @project/queue test:integration
```

Full monorepo regression (unit + integration where packages define them):

```bash
pnpm test
```

## Deterministic provider fixtures

| Boundary | Substitute | Evidence scope |
| --- | --- | --- |
| Screen vision HTTP | `screenVisionAnswerEngineFactory` → `FakeAnswerEngine` | Auth, flags, coalescing, orchestration — not live vision models |
| Language barrier HTTP | `languageBarrierTranslationEngineFactory` → `FakeTranslationEngine` | Auth, flags, coalescing — not live translation APIs |
| Realtime assistance | `assistanceServiceFactory` / transcription fakes | Protocol + session wiring — not live OpenAI Realtime |
| Usage persist job | Real Redis + Postgres + `processUsagePersist` | Queue→ledger idempotency — no provider call |
| Auth email | `FakeEmailSender` | Delivery records only — no SMTP |

There is **no** default live-provider smoke path in CI. If credentials are present locally, do not treat accidental provider reachability as M56 proof.

## CI

GitHub Actions `CI` starts Postgres 16 and Redis 7 as job services, copies `.env.example` → `.env`, sets a test `BETTER_AUTH_SECRET`, and runs `pnpm test`. Deterministic suites must not require production secrets or paid accounts.

## Known gaps (deferred)

- Full browser/desktop user journeys → **M57**
- Launch readiness / TLS / cutover → **M58–M62**
- Live Stripe, Authenticode, remote alert webhooks → deferred milestones
- Hardware microphone/screen capture in CI → manual smoke only
