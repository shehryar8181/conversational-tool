# ORVAYA Adversarial QA — Phase 5  
# Database, Redis, Background Jobs, Concurrency, and Recovery

**Date:** 2026-10-18  
**Base HEAD:** `c2b7874` (`main`)  
**Git commit created this phase:** none  
**Working tree:** dirty (branding/UI + Phases 1–4 artifacts preserved)

Preserved prior artifacts:

- `phase-1-baseline.md`, `phase-1-scenario-matrix.md`, `phase-1-inventory.json`
- `phase-2-baseline-remediation.md`
- `phase-3-auth-authorization-security.md`
- `phase-4-ai-audio-screen-multilingual.md`

This phase does **not** claim production disaster-recovery readiness, exactly-once processing, or capacity under load.

Evidence modes are labeled:

- **Mock / unit** — no real dependency process required  
- **Disposable integration** — local `*_test` Postgres and/or localhost Redis / BullMQ test prefix  
- **Real-process drill** — Docker `saas-postgres` dump/restore into a disposable `*_restore` database  

---

## 1. Working Tree Preservation

Pre-execution:

- HEAD `c2b7874e85dd9e6c87fbabb3924552014a58a0af` on `main`
- Dirty tree with branding/UI and Phase 1–4 QA work
- No `git reset` / `clean` / stash / commit / push
- No live Paddle; no production DB/Redis mutation
- Disposable restore DB name: `conversational_tool_p5_restore` (dropped after drill)

Phase 5 code changes limited to privacy claim/status guards, new adversarial tests, and this report.

---

## 2. Database Architecture and Transaction Integrity

| Layer | Path |
| --- | --- |
| Pool / Drizzle | `packages/db/src/client/connection.ts` |
| Transactions | `packages/db/src/client/transaction.ts` → `withTransaction` |
| Migrations | Drizzle Kit `packages/db/drizzle/migrations` |
| Critical multi-write | Conversation turns, privacy purge, Paddle webhook lifecycle, quota admission (`pg_advisory_xact_lock`) |

### Findings exercised

| Scenario | Mode | Result |
| --- | --- | --- |
| Mid-transaction throw rolls back prior insert | Disposable PG | PASS (`transaction.integration.test.ts`) |
| Failed tx does not poison pool for next request | Disposable PG | PASS |
| Concurrent duplicate conversation `requestId` | Disposable PG | PASS — one turn |
| Concurrent identical usage `attemptId` | Disposable PG | PASS — one row |
| Fresh migrate of `*_test` DB | Disposable PG | PASS (existing repositories.integration) |

Atomicity guarantee is PostgreSQL transaction rollback via Drizzle — **not** distributed XA.

---

## 3. Concurrent Operations and Connection Management

- Conversation + usage unique indexes + application idempotent insert paths hold under parallel `Promise.all`.
- Personal workspace concurrent provisioning already covered in existing suite.
- Admin bootstrap concurrent serialization already covered.
- Pool exhaustion / live Postgres process kill mid-request: **not** chaos-injected against the shared local compose instance (would risk other workspaces using `saas-postgres`); readiness stubs remain in `health.integration.test.ts`.

---

## 4. Redis Failure and Recovery

Actual Redis usage: **BullMQ + health only**. Auth rate limits are Postgres; quota locks are Postgres advisory locks; no Redis cache/authz layer.

| Scenario | Mode | Result |
| --- | --- | --- |
| Producer/GENERAL reconnect capped (`retryLimit`) | Unit | PASS — returns `null` after limit |
| WORKER reconnect continues (bounded delay ≤5s) | Unit | PASS |
| PING / health (localhost Redis) | Real Redis | PASS (existing) |
| API readiness fail-closed when Redis stubbed unhealthy | Mock stub | PASS (`health.integration.test.ts`) |
| Redis process kill mid-job on shared compose | BLOCKED | Would disrupt shared `saas-redis`; covered by reconnect policy unit + queue retry tests instead |

Producer posture: fail closed for enqueue / readiness. Worker posture: keep reconnecting.

---

## 5. Background Jobs, Retries, and Idempotency

Stack: BullMQ via `@project/queue`, stable jobIds (`usage-${attemptId}`, `privacy-export-…`, `privacy-purge-…`).

| Scenario | Mode | Result |
| --- | --- | --- |
| usage.persist → Postgres idempotent | Disposable Redis+PG | PASS (existing + re-run) |
| Duplicate enqueue same attemptId while pending | Disposable Redis | PASS — single processor invocation |
| Retry-once then success | Disposable Redis | PASS (existing) |
| Finite attempts for permanent failure | Disposable Redis | PASS (existing) |
| Worker shutdown during in-flight job | Disposable Redis | PASS — drains/stops without crash |
| Privacy export/deletion job functions | Disposable PG | PASS + new concurrency/status guards |

Delivery model: **at-least-once** with application idempotency (unique keys / status CAS). **Not** exactly-once.

---

## 6. Worker Shutdown and Durable Event Recovery

- `WorkerRuntime` DRAINING → STOPPED verified during Phase 5 shutdown test.
- In-flight job hit configured execution timeout during forced hold; worker still reached STOPPED (no unhandled rejection of the test process).
- Queue ↔ DB consistency for usage: Postgres unique `attempt_id` + queue jobId dedup.
- No generic outbox table; privacy/usage rely on stable jobIds + idempotent handlers. Enqueue-after-commit gaps for fail-open metering remain documented product behavior (`ai-usage-metering-gap` logs) — not changed in Phase 5.

---

## 7. Migrations and Schema Integrity

| Check | Result |
| --- | --- |
| `pnpm db:check` (drizzle-kit check) | PASS |
| Migrated disposable `*_test` DB | PASS |
| Dual concurrent migration lock chaos | SKIPPED (tooling not stressed; risk documented) |
| Rewrite of applied migrations | Not performed |

---

## 8. Backup and Restore Drill

**Real-process disposable drill — PASSED**

1. Seeded marker user in migrated `*_test` database.  
2. Created custom-format dump via Docker `pg_dump` inside `saas-postgres` (host had no `pg_dump`).  
3. Created disposable DB `conversational_tool_p5_restore`.  
4. Restored dump via Docker `pg_restore`.  
5. Verified `public` table count > 5 and marker email present.  
6. Dropped restore DB in `afterAll`.

Test: `packages/db/src/testing/backup-restore.integration.test.ts`  
Artifact dir: `infrastructure/ops/backups/phase5-restore-drill/` (temporary dumps cleaned when possible)

Limitations: logical dump only; not PITR; not production storage encryption validation; compose Postgres is shared local-dev (drill used only `*_test` / `*_restore` names).

---

## 9. Privacy and Billing Persistence Boundaries

### DEF-P5-01 (confirmed + fixed) — MEDIUM

| Field | Detail |
| --- | --- |
| **Subsystem** | Privacy export/deletion status transitions |
| **Issue** | `markExportReady` updated by id alone, so a **failed** export could be resurrected to `ready` with a new artifact. Deletion claim allowed `requested` **or** `processing`, weakening exclusive claim semantics for concurrent workers. |
| **Expected** | Ready only from `processing`; exclusive `requested` → `processing` claim; concurrent losers skip |
| **Actual** | Failed → ready possible; dual claim possible |
| **Fix** | Status-guarded `markExportReady` / `markDeletionCompleted`; CAS `markDeletionProcessing` from `requested` only; deletion processor claim/re-read path |
| **Regression** | `privacy-lifecycle.integration.test.ts` — “does not resurrect…”, “serializes concurrent deletion…” |

Paddle webhook persistence/idempotency: existing integration coverage retained (not re-chaos’d for Phase 6).  
Live billing: not enabled.

---

## 10. Confirmed Defects and Fixes

| ID | Severity | Status |
| --- | --- | --- |
| **DEF-P5-01** | MEDIUM | Fixed — privacy export/deletion status CAS |
| — | — | No CRITICAL/HIGH data-loss defects confirmed in disposable scope |

INFO: Redis mid-job kill on shared compose left blocked; pool exhaustion stress deferred.

---

## 11. Automated Test Results

| Command | Exit | Counts |
| --- | --- | --- |
| `pnpm --filter @project/db test` | 0 | **67** passed / 15 files |
| `pnpm --filter @project/queue test` | 0 | **14** passed / 3 files |
| `pnpm --filter @project/redis test` | 0 | **4** passed / 2 files |
| API `health` + `usage-persist` integration | 0 | **10** passed |
| `pnpm --filter @project/{db,queue,redis} typecheck` | 0 | PASS |
| `pnpm --filter @project/{db,queue,redis} lint` | 0 | PASS |
| `pnpm db:check` | 0 | PASS |

New/extended tests:

- `packages/db/src/client/transaction.integration.test.ts` (4)  
- `packages/db/src/testing/backup-restore.integration.test.ts` (1)  
- Privacy lifecycle +2 cases  
- `packages/redis/src/client/connection.test.ts` (2)  
- `packages/queue/src/queue-idempotency.integration.test.ts` (2)  

---

## 12. Tests Skipped or Blocked

| Item | Status | Reason |
| --- | --- | --- |
| Kill Redis/Postgres process mid-flight on compose | BLOCKED | Shared `saas-postgres` / `saas-redis` used by local apps |
| Host `pg_dump` path | N/A | Used Docker mode successfully |
| PITR / encrypted offsite restore | BLOCKED | Not configured in this environment |
| Full concurrent Paddle webhook storm | DEFERRED | Phase 6 |
| Production migration failure injection | BLOCKED | Safety |

---

## 13. Remaining Risks

- Usage metering still **fail-open** for the user-facing path when persist/enqueue fails (logged gap) — intentional product tradeoff, not Phase 5 rewrite.  
- Crash-recovery path for deletion status `processing` can still allow a second sequential redelivery to re-enter purge (idempotent deletes mitigate).  
- Shared local compose is not a chaos sandbox; dedicated ephemeral compose profiles would improve Phase 5+ coverage.  
- Quota/webhook concurrency stress remains Phase 6.  
- Local logical restore ≠ production DR.

---

## 14. QA Artifact Path

`docs/development/adversarial-qa/phase-5-database-redis-jobs-recovery.md`

---

## 15. Git Status — No Commit

- HEAD remains `c2b7874` on `main`  
- Working tree remains dirty  
- **No commit, push, deploy, or live billing**  

---

## Acceptance checklist

- [x] DB/Redis/job architecture inspected  
- [x] Transaction + constraint concurrency tested  
- [x] Connection cleanup after failed tx tested  
- [x] Redis reconnect policy + readiness behavior tested  
- [x] Job retry / duplicate / idempotency tested  
- [x] Worker shutdown with in-flight work tested  
- [x] DB↔queue boundaries examined  
- [x] Migration check + migrated test DB  
- [x] Genuine disposable backup/restore drill  
- [x] Privacy durable job ownership/retry guards  
- [x] DEF-P5-01 fixed with regression  
- [x] Commands/counts recorded  
- [x] Modes distinguished  
- [x] Phase 5 report created  
- [x] Prior artifacts preserved  
- [x] No production / live billing  
- [x] No Git commit  
