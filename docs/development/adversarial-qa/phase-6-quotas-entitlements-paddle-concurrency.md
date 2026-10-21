# ORVAYA Adversarial QA — Phase 6  
# Customer Portal, Admin Operations, Usage Metering, Quotas, Feature Flags, Entitlements, and Paddle Billing Concurrency

**Date:** 2026-10-18  
**Base HEAD:** `c2b7874` (`main`)  
**Git commit created this phase:** none  
**Working tree:** dirty (branding/UI + Phases 1–5 artifacts preserved)

Preserved prior artifacts:

- `phase-1-baseline.md`, `phase-1-scenario-matrix.md`, `phase-1-inventory.json`
- `phase-2-baseline-remediation.md`
- `phase-3-auth-authorization-security.md`
- `phase-4-ai-audio-screen-multilingual.md`
- `phase-5-database-redis-jobs-recovery.md`

Evidence modes:

- **Mock / unit** — no provider network; stubbed DB/queue where noted  
- **Disposable integration** — local migrated `*_test` Postgres + Fastify inject + signed webhook fixtures  
- **Not live Paddle** — no checkout charges, refunds, or production webhook delivery

This phase does **not** claim production billing readiness, live Paddle integration validation, or an approved free/pro commercial matrix.

---

## 1. Working Tree Preservation

Pre- and post-execution checks:

| Check | Result |
| --- | --- |
| HEAD | `c2b7874e85dd9e6c87fbabb3924552014a58a0af` |
| Branch | `main` |
| Commit created | **none** |
| Destructive git ops | none (`reset` / `clean` / stash / push unused) |
| Branding/UI dirt | preserved untouched by Phase 6 edits |
| Phases 1–5 QA docs | preserved; this file added alongside |

Phase 6 code/test touchpoints (additive):

| Path | Change |
| --- | --- |
| `packages/db/src/repositories/entitlement-assignments-repository.ts` | `acquirePaddleWebhookEventLock` + `advisoryLockKeyForPaddleEventId` |
| `packages/db/src/index.ts` | export lock helpers |
| `apps/api/src/modules/billing/subscription-lifecycle-service.ts` | acquire event lock at start of webhook TX |
| `apps/api/test/integration/paddle-subscription-lifecycle.integration.test.ts` | concurrent storm + subscription IDOR |
| `apps/api/test/integration/entitlements-quotas.integration.test.ts` | last-slot race + forged `userId` |
| `apps/api/test/integration/feature-flags.integration.test.ts` | client query override ignored |
| `apps/api/src/modules/usage/usage-metering-service.test.ts` | fail-open / gap logging |
| `packages/db/src/privacy/privacy-lifecycle.integration.test.ts` | sequential deletion redelivery |

Note: after adding the lock export, `@project/db` dist was rebuilt (`pnpm --filter @project/db build`) so API typecheck/vitest resolve the new members. Dist rebuild is a local build artifact, not a product behavior change.

---

## 2. Metering and Idempotency

### Architecture (inspected)

| Layer | Path |
| --- | --- |
| Metering service | `apps/api/src/modules/usage/usage-metering-service.ts` |
| Usage events repo | `packages/db` AI usage events + unique `attemptId` |
| Docs | `docs/architecture/ai-usage-metering.md` |
| Quota admission | `apps/api/src/modules/entitlements/quota-admission-service.ts` + `pg_advisory_xact_lock` per user |

Flow: trusted server attribution → preferred synchronous/idempotent insert → on failure enqueue `usage.persist` → if both fail, log `ai-usage-metering-gap` with `completeness: uncertain` and **do not throw** to the user-facing path (documented fail-open). Missing usage stays `measurementSource: 'unavailable'`; zeros are not invented.

### Scenarios executed

| Scenario | Mode | Result |
| --- | --- | --- |
| Persist succeeds; no gap log | Unit | PASS |
| DB insert + enqueue both fail → caller not thrown; gap logged | Unit | PASS |
| Gap log observable with `completeness: uncertain` | Unit | PASS |
| Unavailable usage not coerced to zero tokens | Unit | PASS |
| Same `attemptId` admission idempotent | Disposable PG | PASS (existing + retained) |
| Concurrent identical usage `attemptId` uniqueness | Disposable PG | PASS (Phase 5 retained) |

### Metering enqueue fail-open (Phase 5 carry-forward)

**Investigation conclusion:** When provider work has already produced a result, metering persistence/enqueue failure does **not** fail the user response. Loss of durable usage is possible if every persist path is down; recovery is log-driven observation (`ai-usage-metering-gap`), not an outbox. Quota admission and completed usage events are related but not a single atomic reservation+usage ledger for all features.

**Product decision:** Fail-open preserved intentionally (availability over lossless metering). No silent flip to fail-closed. Documented as **INFO / commercial-ops risk**, not auto-remediated with a workflow platform.

---

## 3. Quotas and Concurrent Admission

### Enforcement path

1. Session auth establishes `userId` server-side.  
2. `QuotaAdmissionService.admit` takes `pg_advisory_xact_lock` for that user.  
3. Effective entitlement policy quotas evaluated; reservations/idempotent `attemptId` applied.  
4. Hard rejection uses `QUOTA_EXCEEDED` (distinct from provider/infra failures).

Default/pro product policies currently carry **empty quotas** with `allowAllCapabilities: true`. Strict concurrent enforcement is proven against `TEST_RESTRICTED_ENTITLEMENT_POLICY` (test fixture only — not a commercial plan).

### Scenarios executed

| Scenario | Mode | Result |
| --- | --- | --- |
| Below-limit admit | Disposable PG | PASS |
| Concurrent requests under restricted daily limit | Disposable PG | PASS (existing atomic test) |
| Last remaining unit: 6 concurrent contenders → exactly 1 admit, 5 `QUOTA_EXCEEDED` | Disposable PG | **PASS (new)** |
| Same `attemptId` retry idempotent | Disposable PG | PASS |
| Capability denial for restricted fixture | Disposable PG | PASS |
| Client-forged `?userId=` on entitlement read ignored | Disposable PG | **PASS (new)** |

**Guarantee statement:** With advisory locks + fixture quotas, concurrent admission cannot silently exceed the hard request-attempt limit for that user. Approximate/eventual limits are **not** the code path under test when numeric quotas are configured.

---

## 4. Entitlements and Feature Flags

### Entitlements

| Item | Finding |
| --- | --- |
| Sources | subscription (`paddle`), admin/manual, default assignment |
| Precedence | Protected sources (e.g. admin) preserved on Paddle cancel (existing M60 tests) |
| Client plan labels | Cannot grant capabilities; server evaluates assignment + policy |
| `allowAllCapabilities` on `default` / `pro` | Still `true` — **commercial policy blocker** (SEC-P1-05 / Phase 3); **not changed** |

### Feature flags

| Scenario | Mode | Result |
| --- | --- | --- |
| Authenticated client-visible flags | Disposable PG | PASS |
| Unauthenticated denied | Disposable PG | PASS |
| Query params `?screen_vision=true` cannot enable a server-disabled flag | Disposable PG | **PASS (new)** |
| Screen vision / language barrier blocked when flag disabled before provider work | Disposable PG | PASS |

Server config / DB-backed evaluation remains authoritative. Fail-open vs fail-closed is flag-class specific; product defaults for client-visible AI flags remain enabled unless overridden in server config.

---

## 5. Customer Portal Security

Representative ownership checks (disposable users A/B):

| Scenario | Mode | Result |
| --- | --- | --- |
| Entitlement GET ignores forged `userId` query (B cannot read A’s assignment) | Disposable PG | PASS |
| Billing subscription GET returns only session user’s effective plan | Disposable PG | **PASS (new IDOR case)** |
| Portal session creation only for authenticated account mapping | Disposable PG | PASS (existing) |
| Checkout attempt lookup cross-account denied | Disposable PG | PASS (`paddle-billing`) |
| Privacy export ownership cross-account rejected | Disposable PG | PASS (existing) |

UI branding/UX not modified.

---

## 6. Admin Operations and Auditing

Phase 6 relied on prior Phase 3 coverage for admin principals, forged roles, and audit attribution, plus existing billing tests that prove admin entitlement assignments survive Paddle cancellation (`billing.entitlement.preserved_protected_source`).

No new admin permission roles invented. No privilege weakening.

| Area | Status |
| --- | --- |
| Admin vs user denial (Phase 3 suite) | Retained / not re-broken |
| Admin grant precedence vs Paddle revoke | PASS (lifecycle suite) |
| Broad new admin concurrency matrix | Deferred gaps noted as INFO |

---

## 7. Paddle Webhook Concurrency

### Model (inspected)

1. Signature verify **before** trusted processing.  
2. `withTransaction` → **`acquirePaddleWebhookEventLock(tx, eventId)`** (Phase 6) → select existing event → mutate subscription/entitlements → persist `paddle_event_id` unique row.  
3. Duplicate already `processed`/`ignored` short-circuits.  
4. Unmatched correlation → pending / `503` for provider retry.  
5. Stale `occurred_at` ignored (`billing.subscription.stale_event_ignored`).

### Defect fixed

**DEF-P6-01 — MEDIUM — Fixed**

| Field | Detail |
| --- | --- |
| Subsystem | Paddle webhook lifecycle |
| Issue | Concurrent duplicate deliveries of the same `event_id` could both pass the pre-insert existence check and race subscription/entitlement mutations before the unique event row landed |
| Expected | One durable event row; one coherent subscription + entitlement outcome |
| Actual (pre-fix) | Race window between select-existing and insert under parallel handlers |
| Root cause | Idempotency depended on unique insert alone without serializing the claim |
| Fix | `pg_advisory_xact_lock` keyed by paddle event id at TX start |
| Regression | `serializes concurrent duplicate webhook deliveries for the same event id` — 8 parallel signed posts → all 200, ≥1 duplicate ack, **exactly 1** event row `processed`, one subscription, `pro` assignment |

### Scenarios executed (signed fixtures / mocks)

| Scenario | Result |
| --- | --- |
| Valid signed lifecycle sequence | PASS |
| Signature / unsupported types (billing suite) | PASS |
| Sequential duplicate delivery | PASS |
| **Concurrent duplicate storm (n=8, same event id)** | PASS |
| Stale out-of-order activation after cancel | PASS |
| Scheduled cancel keeps access while status active | PASS |
| Unmatched subscription → pending/`503` | PASS |
| Admin grant preserved on cancel | PASS |

**Explicit non-claim:** Fixture-signed webhook tests do **not** prove live Paddle network integration or production billing readiness.

---

## 8. Subscription Lifecycle Integrity

| Transition | Result |
| --- | --- |
| `transaction.completed` → pro assignment | PASS |
| `subscription.canceled` revokes paddle-sourced pro | PASS |
| Scheduled cancellation while still active keeps access | PASS |
| Older activation after cancel ignored | PASS |
| Duplicate webhook delivery | PASS |
| Concurrent duplicates (DEF-P6-01) | PASS |
| Manual/admin grant retained across paddle cancel | PASS |

Commercial matrix / lifecycle policy not invented or rewritten.

---

## 9. Checkout and Customer Portal Billing Boundaries

| Scenario | Mode | Result |
| --- | --- | --- |
| Unauthenticated checkout rejected | Disposable | PASS |
| Server-controlled plan/price mapping | Disposable | PASS |
| Client-supplied price fields / unknown plans rejected | Disposable | PASS |
| Uncertain provider timeout → no blind retry | Disposable | PASS |
| Checkout disabled when Paddle unconfigured | Disposable | PASS |
| Cross-account attempt lookup denied | Disposable | PASS |
| Portal session only for authenticated account | Disposable | PASS |
| Live checkout / real charges | — | **NOT RUN** (blocked by safety policy) |

Production approval / live checkout gates unchanged.

---

## 10. Privacy Export and Deletion Retry Follow-Up

DEF-P5-01 CAS guards re-verified:

| Scenario | Result |
| --- | --- |
| Failed export not resurrected via `markExportReady` | PASS |
| Concurrent deletion claims serialize; one purge completes | PASS |
| Sequential redelivery while/after `processing` completes idempotently; bystander user untouched | **PASS (new Phase 6)** |

Deletion redelivery is allowed to re-enter when status is already terminal/`processing` per existing handler contract; asserts completion without cross-user damage rather than treating every redelivery as hard error.

---

## 11. Confirmed Defects and Fixes

### DEF-P6-01 — MEDIUM — Fixed

- **Affected:** Paddle webhook concurrent duplicate processing  
- **Reproduction:** 8 parallel `POST /api/v1/billing/webhooks/paddle` with identical signed body/`event_id` after checkout  
- **Expected:** Single processed event; single subscription; coherent entitlements  
- **Actual (pre):** Race before unique event persistence  
- **Root cause:** Missing per-event serialization before mutate  
- **Impact:** Potential duplicate entitlement/subscription side effects under webhook storms  
- **Fix:** `acquirePaddleWebhookEventLock` in webhook TX  
- **Regression:** paddle-subscription-lifecycle concurrent storm test — PASS  

### INFO — Metering fail-open gap (not a silent “fix”)

- Documented + unit-tested; product availability tradeoff retained.  
- Severity if untreated in production ops: **HIGH** accounting risk under total persist outage; **no recovery outbox** today.

### INFO — Commercial `allowAllCapabilities`

- Unchanged; product-owner decision required. Not classified as an auth bypass without evidence of unintended privilege relative to intended unrestricted default.

---

## 12. Automated Test Results

Commands and real outcomes (2026-10-18 local):

```text
pnpm --filter @project/db build
→ exit 0

pnpm --filter @project/api typecheck
→ exit 0

pnpm --filter @project/db typecheck
→ exit 0

pnpm db:check
→ exit 0 (drizzle-kit check: Everything's fine)

pnpm --filter @project/api lint
→ exit 0

pnpm --filter @project/db lint
→ exit 0

pnpm --filter @project/api exec vitest run \
  test/integration/paddle-subscription-lifecycle.integration.test.ts \
  test/integration/paddle-billing.integration.test.ts
→ exit 0 | 2 files | 19 passed

pnpm --filter @project/api exec vitest run \
  test/integration/entitlements-quotas.integration.test.ts \
  test/integration/feature-flags.integration.test.ts \
  src/modules/usage/usage-metering-service.test.ts
→ exit 0 | 3 files | 15 passed

pnpm --filter @project/db exec vitest run \
  src/privacy/privacy-lifecycle.integration.test.ts
→ exit 0 | 1 file | 8 passed
```

Focused Phase 6 aggregate (these suites): **42 tests passed**, **0 failed**.

Full monorepo `pnpm test` was not re-run end-to-end in this phase (bounded validation per Phase 5/6 guidance); adjacent packages above were exercised.

---

## 13. Tests Skipped or Blocked

| Item | Status | Prerequisite |
| --- | --- | --- |
| Live Paddle checkout / real charges | BLOCKED | Safety policy; production billing unapproved |
| Live Paddle webhook delivery from Paddle network | BLOCKED | Would require live/sandbox account traffic |
| Shared Compose DB/Redis process-kill chaos | BLOCKED | Shared environment risk (Phase 5) |
| Unbounded webhook flood / Phase 8 perf campaign | SKIPPED | Deferred; bounded n=8 storm only |
| Invented free/pro feature matrix tests | NOT APPLICABLE | Commercial policy unresolved |
| Full `pnpm test` monorepo sweep | SKIPPED | Focused suite after fixes; no unexplained regressions in touched packages |

---

## 14. Commercial and Production Blockers

1. **`default` and `pro` both use `allowAllCapabilities: true`** — owner must define paid/free capability split before treating plans as commercially differentiated.  
2. **Production billing / M61 cutover remains unapproved** — fixture tests ≠ live readiness.  
3. **Metering fail-open** — durable usage can be lost without outbox when all persist paths fail; ops must monitor `ai-usage-metering-gap`.  
4. **No claim** of production DR, PITR, or capacity under load.

---

## 15. QA Artifact Path

`docs/development/adversarial-qa/phase-6-quotas-entitlements-paddle-concurrency.md`

Prior phases intact under the same directory.

---

## 16. Git Status — No Commit

- HEAD remains `c2b7874e85dd9e6c87fbabb3924552014a58a0af`.  
- Working tree remains dirty with pre-existing branding/UI and QA work plus Phase 6 edits.  
- **No commit, push, deploy, live charge, or production approval change** was performed.

### Acceptance checklist

- [x] Dirty tree and Phases 1–5 preserved  
- [x] Metering/quota/entitlement/flag/customer/admin/Paddle paths inspected  
- [x] Metering idempotency + fail-open coverage  
- [x] Quota boundary + concurrent admission  
- [x] Client-controlled fields cannot grant server capabilities  
- [x] Feature-flag trust boundary tested  
- [x] Customer ownership + portal/checkout authz covered  
- [x] Duplicate/concurrent Paddle webhooks tested on durable path  
- [x] Subscription lifecycle concurrency/stale coverage  
- [x] Phase 5 metering fail-open + deletion redelivery investigated  
- [x] DEF-P6-01 fixed with regression test  
- [x] Live billing remains disabled / unapproved  
- [x] Commercial policy not invented  
- [x] Commands/results documented  
- [x] Phase 6 report created  
- [x] No commit/deploy/live charge  
