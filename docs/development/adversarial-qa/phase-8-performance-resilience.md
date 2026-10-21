# ORVAYA Adversarial QA — Phase 8  
# Bounded Performance, Resource Exhaustion, Scalability, and Resilience Testing

**Date:** 2026-10-18  
**Base HEAD:** `c2b7874` (`main`)  
**Git commit created this phase:** none  
**Working tree:** dirty (branding/UI + Phases 1–7 artifacts preserved)

Preserved prior artifacts under `docs/development/adversarial-qa/` (phase-1 … phase-7).  
**New:** `phase-8-performance-resilience.md`, `phase-8-measurements.json`.

This phase does **not** claim production capacity, live AI/provider performance, or launch readiness.

Evidence modes:

- **Fastify inject baseline** — in-process HTTP (not network RTT)  
- **Disposable `*_test` Postgres** — pool pressure without Compose kill  
- **Namespaced local Redis / BullMQ** — queue pressure; shared Redis not terminated  
- **Fake AI providers** — latency/abort control  
- **Unit/renderer lifecycle** — Electron listener cleanup without hardware  

---

## 1. Working Tree Preservation

| Check | Result |
| --- | --- |
| HEAD | `c2b7874e85dd9e6c87fbabb3924552014a58a0af` |
| Branch | `main` |
| Commit | **none** |
| Destructive git / shared process kill | none |
| Phases 1–7 QA docs | preserved |

---

## 2. Resource-Boundary Inventory

| Boundary | Config / path | Default / note |
| --- | --- | --- |
| HTTP body size | `API_BODY_LIMIT_BYTES` / `api-http-config.ts` | 1 MiB (1–20 MiB clamp) |
| PG pool | `DB_POOL_MAX` / `connection.ts` | max 10; idle 10s; acquire 5s |
| Auth rate limits | Better Auth windows | sign-in/sign-up/reset (Postgres-backed) |
| Realtime | `realtime-config.ts` | per-user / global connection caps; `maxMessageBytes` |
| Assistance concurrency | assistance config | `maxConcurrentPerStream: 1` (tests) |
| BullMQ worker | `WORKER_CONCURRENCY` | 2; attempts 3; backoff 500ms |
| Resume / vision bodies | route `bodyLimit` | feature-specific caps |
| Conversation history | M53 caps | 500 turns / 500 search matches |
| Metering | UsageMeteringService | fail-open on persist gap (Phase 6) |

Prior M53 structural optimizations (`docs/architecture/performance.md`) remain the code baseline for export/analytics/history bounds.

---

## 3. Baseline Performance Measurements

Environment: local Windows, Docker Postgres+Redis healthy, Vitest + Fastify `inject`, migrated `conversational_tool_test`.

| Workload | n / concurrency | median | p95 | max | errors |
| --- | --- | --- | --- | --- | --- |
| `GET /health/live` (warm 5) | 40 / 1 | **0.25 ms** | **0.61 ms** | 0.75 ms | 0 |
| `GET /api/v1/me/entitlements` | 20 / 20 | **129 ms** | **136 ms** | 138 ms | 0 |
| Wall time for 20 concurrent entitlement reads | — | — | — | **138 ms** wall | 0 |

Source: `apps/api/test/integration/performance-baseline.integration.test.ts` → `phase-8-measurements.json`.

**Caveat:** inject timings exclude TLS, CDN, and multi-instance contention. p95 on n=40 is indicative only.

---

## 4. API Latency and Throughput

| Scenario | Result |
| --- | --- |
| Sequential health baseline | PASS |
| Concurrent authenticated entitlement reads (20) | PASS — 0 errors |
| Oversized body → 413 within 2s | PASS |
| Burst unauthenticated `/me` → all 401 | PASS |
| Auth rate-limit correctness | Covered by existing auth integration (not re-flooded) |

No production SLA invented. Candidate local inject targets for owner approval: health p95 < 5 ms; authenticated entitlements p95 < 500 ms under concurrency 20 on similar hardware.

---

## 5. PostgreSQL Pool and Query Performance

| Scenario | Result |
| --- | --- |
| Tight pool `max=2`, 8 concurrent `pg_sleep(0.15)` holders | PASS — ≥2 succeed; pool recovers; `waitingCount=0` after |
| Shared migrated handle still usable after tight pool close | PASS |
| M53 history/export/analytics bound assertions | PASS (7 tests incl. pool) |
| Phase 5 transaction / concurrent attemptId uniqueness | Retained |

No pool size increase applied. No production EXPLAIN campaign.

---

## 6. Redis and Background-Job Throughput

Namespaced `project:test:<uuid>` queues on **local** Redis (not process-killed).

| Scenario | Result |
| --- | --- |
| Burst 12 distinct `usage.persist` jobs drain | PASS (~0.4s drain) |
| Persistent failure exhausts retries (≤5 attempts observed) | PASS |
| Idempotent duplicate jobId while pending | PASS (Phase 5 suite) |
| Shutdown mid in-flight job | PASS (Phase 5) |
| Redis reconnect strategy caps (unit) | PASS (Phase 5) |

**INFO:** Parallel Vitest queue envs emitted `MaxListenersExceededWarning` on BullMQ `Queue` (test harness noise when ≥11 closing listeners). Not treated as production CRITICAL without evidence outside the test helper.

---

## 7. AI Provider and Realtime Resource Handling

| Scenario | Mode | Result |
| --- | --- | --- |
| Fake assistance abort during delay | Unit | PASS |
| Assistance stale supersession under delay | WS integration | PASS (Phase 7) |
| Realtime auth/limits/protocol | WS | PASS |
| Repeated connect/disconnect cycles (6) then reconnect | WS | PASS (**new**) |
| Live OpenAI latency | — | **SKIPPED** |

---

## 8. Electron Lifecycle and Resource Cleanup

| Scenario | Mode | Result |
| --- | --- | --- |
| Protocol listener unsubscribe on repeated mount/unmount (8 cycles) | Renderer unit | PASS (**new**) |
| Stale suggestion ignored after newer request | Renderer unit | PASS (existing) |
| Desktop E2E auth/settings/relaunch | Electron E2E | PASS (Phase 7; not re-run full suite this phase) |
| Physical mic / heap profiling | — | **BLOCKED** / **SKIPPED** |

`E2E_FAKE_ASSISTANCE` remains the desktop E2E AI mode — not physical audio validation.

---

## 9. File Processing, Metering, and Quota Behavior

| Scenario | Result |
| --- | --- |
| Body / payload limits | PASS (413) |
| Quota last-slot concurrency (restricted fixture) | PASS |
| Metering fail-open | Documented Phase 6 — unchanged |
| Privacy export N+1 bound (M53) | PASS |
| Enormous file DoS / shared infra | **SKIPPED** (safety) |

---

## 10. Dependency Degradation and Recovery

| Scenario | Mode | Result |
| --- | --- | --- |
| Redis unhealthy → live 200, ready 503 | Inject + stub | PASS (health suite) |
| Pool pressure recovery | Disposable small pool | PASS |
| Queue retry exhaustion bounded | Namespaced Redis | PASS |
| Shared Compose Postgres/Redis kill | — | **BLOCKED** (shared infra policy) |
| Genuine disposable Redis process outage | — | **BLOCKED** (no isolated Redis container in suite) |

---

## 11. Confirmed Bottlenecks and Fixes

### DEF-P8-01 — LOW — Test harness defect (fixed)

| Field | Detail |
| --- | --- |
| Subsystem | Queue pressure test |
| Issue | Processor treated BullMQ `Job` as first arg; `JobProcessor` is `(payload, job)` |
| Expected | Burst jobs complete |
| Actual | TypeError on `payload.attemptId` via wrong shape → retries then failure |
| Fix | Correct processor signature in `queue-pressure.integration.test.ts` |
| Regression | Queue pressure suite PASS |

No production CRITICAL/HIGH performance defects confirmed under bounded local workloads.

M53 structural query/UI concurrency improvements remain the primary prior optimizations; Phase 8 did **not** invent new SLAs or pool-size changes.

---

## 12. Before/After Evidence

| Change | Before | After |
| --- | --- | --- |
| Queue burst processor signature | FAIL (TypeError / retries) | PASS — 12/12 complete |
| Realtime connect cycles | Not covered | PASS — 6 cycles + reconnect |
| Desktop listener mount cycles | Not covered | PASS — listeners return to 0 |
| API inject baselines | None recorded | health p95 ~0.6 ms; entitlements×20 p95 ~136 ms |

No production code micro-optimization claimed without comparable before/after on the same product path.

---

## 13. Automated Test Results

```text
pnpm --filter @project/api exec vitest run \
  test/integration/performance-baseline.integration.test.ts \
  test/integration/realtime.integration.test.ts
→ exit 0 | 9 passed

pnpm --filter @project/db exec vitest run \
  src/client/pool-pressure.integration.test.ts \
  src/privacy/build-export.perf.test.ts \
  src/repositories/conversation-history.perf.test.ts \
  src/repositories/product-analytics.perf.test.ts
→ exit 0 | 7 passed

pnpm --filter @project/queue exec vitest run \
  src/queue-pressure.integration.test.ts
→ exit 0 | 2 passed  (after DEF-P8-01 fix)

pnpm --filter @project/ai exec vitest run \
  src/assistance/openai-assistance.test.ts -t "honors abort"
→ exit 0 | 1 passed

pnpm --filter @project/desktop exec vitest run \
  src/renderer/features/assistance/state/use-desktop-assistance.test.tsx \
  -t "unsubscribes protocol"
→ exit 0 | 1 passed

pnpm --filter @project/api exec vitest run \
  test/integration/entitlements-quotas.integration.test.ts \
  test/integration/health.integration.test.ts \
  test/integration/assistance.integration.test.ts
→ exit 0 | 20 passed

pnpm --filter @project/{api,db,queue} typecheck → exit 0
pnpm db:check → exit 0
```

**Focused Phase 8 aggregate (listed suites, counting unique runs):**  
performance+realtime 9 + db 7 + queue 2 + AI abort 1 + desktop listener 1 + API adjacent 20 ≈ **40 passed** in the validation wave (some suites overlap prior phases).

Full monorepo `pnpm test` / full E2E matrix: **SKIPPED** (bounded Phase 8 scope).

---

## 14. Tests Skipped or Blocked

| Item | Status | Reason |
| --- | --- | --- |
| Shared Compose process-kill chaos | BLOCKED | Multi-workspace shared infra |
| Disposable Redis process outage | BLOCKED | No dedicated Redis instance in harness |
| Live OpenAI / paid provider load | SKIPPED | Cost/safety |
| Physical mic / OS screen load | BLOCKED | Hardware |
| Production-scale k6/locust | SKIPPED | Local only; Phase 8 is bounded |
| Arbitrary SLA enforcement | NOT APPLICABLE | No owner-approved SLAs |
| Live Paddle | BLOCKED | Unapproved |

---

## 15. Remaining Risks and Candidate Performance Targets

**Risks**

1. Metering fail-open can lose usage under total persist outage (Phase 6).  
2. Local inject baselines understate real network/auth edge latency.  
3. BullMQ test-env MaxListeners warning may mask harness listener hygiene under parallel Vitest.  
4. No multi-instance connection-budget model validated (API×N × `DB_POOL_MAX`).  
5. Desktop heap growth under hours-long listening sessions not profiled.

**Candidate targets (require owner approval — not current contracts)**

| Surface | Candidate |
| --- | --- |
| Health live (inject) | p95 < 5 ms |
| Authenticated entitlements (inject, c=20) | p95 < 500 ms |
| usage.persist burst (12 jobs, local) | drain < 5 s |
| WS connect/disconnect cycle | no per-user limit exhaustion after clean close |

---

## 16. QA Artifact Path

- `docs/development/adversarial-qa/phase-8-performance-resilience.md`  
- `docs/development/adversarial-qa/phase-8-measurements.json`

---

## 17. Git Status — No Commit

HEAD remains `c2b7874e85dd9e6c87fbabb3924552014a58a0af`.  
Working tree remains dirty.  
**No commit, push, deploy, live charge, or production configuration change.**

### Acceptance checklist

- [x] Resource boundaries inspected  
- [x] Reproducible local baseline recorded  
- [x] Bounded API concurrency tested  
- [x] Postgres pool pressure measured  
- [x] Redis/queue pressure + recovery (namespaced) tested  
- [x] AI abort/delay + realtime cycles covered  
- [x] Electron listener lifecycle assessed  
- [x] Upload/body limits + metering/quota under bounded load checked  
- [x] Dependency degradation (stub/ready) evaluated; shared kill BLOCKED  
- [x] DEF-P8-01 fixed with regression  
- [x] Mock vs real-service modes distinguished  
- [x] Phase 8 report + measurements recorded  
- [x] Prior artifacts preserved; no commit  
