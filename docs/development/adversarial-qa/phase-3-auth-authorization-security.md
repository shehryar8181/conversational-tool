# ORVAYA Adversarial QA — Phase 3  
# Authentication, Authorization, Tenant Isolation, and Security

**Date:** 2026-10-17  
**Base HEAD:** `c2b7874` (`main`)  
**Git commit created this phase:** none  
**Working tree:** dirty (branding + Phase 1/2 artifacts preserved)

Preserved prior artifacts:

- `phase-1-baseline.md`, `phase-1-scenario-matrix.md`, `phase-1-inventory.json`
- `phase-2-baseline-remediation.md`

This phase does **not** claim the product is production-secure or launch-ready.

---

## 1. Security scope

Exercised against the real local test API (`buildTestApp` + PostgreSQL test DB):

- Cookie session auth (Better Auth at `/api/v1/auth`)
- Cross-account IDOR on conversation history, resume imports, privacy export/deletion
- Admin least-privilege (`SUPPORT` / `ANALYST` vs mutation permissions)
- Cookie CSRF Origin allowlist on non-auth mutations
- Mass-assignment resistance on `/me`
- `AUTH_RATE_LIMIT_ENABLED` production fail-closed configuration
- Electron preload / sender-trust / window security (existing unit suite)

Live Paddle, real email delivery, desktop E2E packaging, and production cutover were not executed.

---

## 2. Authentication and authorization architecture (discovered)

| Layer | Location | Behavior |
| --- | --- | --- |
| Better Auth | `packages/auth/src/server/create-auth.ts` | `AUTH_BASE_PATH=/api/v1/auth`; DB rate limits; CSRF/origin checks enabled; cookies `httpOnly`, `sameSite=lax`, `secure` in production |
| Session gate | `requireAuthSession` → `requireAuthenticated` | Identity from trusted session only |
| Admin gate | `requireAdminPrincipal` + `requireAdminPermission` | Role map in `permissions.ts`; client headers ignored |
| Cookie CSRF | `apps/api/src/plugins/cookie-csrf.ts` | Cookie + unsafe method → Origin must be allowlisted; missing Origin fail-closed in production |
| Ownership | Services pass `identity.userId` into repos | Body `userId` / role fields not authoritative |

---

## 3. Attack scenarios executed

| Area | Scenario | Result |
| --- | --- | --- |
| IDOR | Foreign conversation turn/delete using owner session UUID | Denied after fix (404); owner data intact |
| IDOR | Foreign resume GET (existing) / discard / analyze | Discard was 200+`discarded:false` → fixed to 404; owner intact |
| IDOR | Foreign privacy export download | 404; no artifact leak |
| IDOR | Foreign privacy deletion using owner email confirmation | 400 validation; owner remains active |
| Admin | SUPPORT + spoofed `x-admin-role` → disable user | 403; victim stays ACTIVE |
| Admin | ANALYST → devices:revoke | 403; device remains listed |
| CSRF | PATCH `/me` with evil Origin + session cookie | 403; profile unchanged |
| Mass assignment | PATCH `/me` with `role`/`userId`/`isAdmin` | 400 strict schema |
| Config | Prod + `AUTH_RATE_LIMIT_ENABLED=false` | Throws (unit) |
| Config | Unset rate-limit env | Defaults `true` (unit) |
| Config | Invalid boolean | Throws (unit) |
| Electron | contextIsolation / sender trust / preload surface | Existing tests PASS (16) |

Representative pre-existing coverage still relied on: auth session lifecycle, device ownership, billing attempt isolation, conversation GET IDOR, admin `/admin/me` gates, CORS allowlist.

---

## 4. Confirmed findings and remediation

### SEC-P3-01 — MEDIUM — Confidence: high

**Subsystem:** Conversation history ensure/create  
**Issue:** Reusing another account’s `sessionId` on `POST .../turns` hit primary-key `onConflictDoNothing`, then threw `UNKNOWN` → HTTP **500** instead of a clean ownership denial. No cross-owner turn attachment was observed (owner filter held), but the error path was unsafe/noisy.  
**Fix:** `packages/db/src/repositories/conversation-history-repository.ts` — throw `DatabaseError('NOT_FOUND')` when the id is taken by another owner.  
**Regression:** `adversarial-authz.integration.test.ts` conversation mutation case.  
**Verified:** 404; owner turn count remains 1.

### SEC-P3-02 — MEDIUM — Confidence: high

**Subsystem:** Resume import discard  
**Issue:** `DELETE /me/resume-imports/:id` for a foreign import returned **200** with `{ discarded: false }` instead of matching GET’s **404** existence-hiding semantics. Repository ownership filter prevented mutation, but the API response was inconsistent and weaker for clients/automation.  
**Fix:** `apps/api/src/modules/resume-import/resume-import-service.ts` — throw `NOT_FOUND` when discard updates zero rows.  
**Regression:** adversarial resume discard/analyze case.  
**Verified:** 404; owner GET still 200.

### SEC-P3-03 — INFO — Configuration observation (Phase 2 carry-forward)

Ambient shell `AUTH_RATE_LIMIT_ENABLED=false` can still disable a non-test API process because dotenv does not override existing env vars. Production `loadAuthConfig` **already fails closed** if rate limiting is disabled. Unit coverage for that guard was missing and is now added. No production default change required.

### SEC-P1-05 / commercial entitlements — product-owner decision (not reclassified)

`default` and `pro` still use `allowAllCapabilities: true`. Documented commercial readiness blocker; not treated as an authorization bypass without evidence of unintended privilege grant.

---

## 5. Changes made

| File | Type |
| --- | --- |
| `packages/db/src/repositories/conversation-history-repository.ts` | Application fix |
| `apps/api/src/modules/resume-import/resume-import-service.ts` | Application fix |
| `packages/config/src/auth-config.test.ts` | Config regression tests (+4) |
| `apps/api/test/integration/adversarial-authz.integration.test.ts` | New Phase 3 suite (7 tests) |

No branding/UI redesign. Live billing untouched. No commit.

---

## 6. Automated test results

| Command | Result |
| --- | --- |
| `vitest` `@project/config` `auth-config.test.ts` | **9/9 PASS** |
| `vitest` `adversarial-authz.integration.test.ts` | **7/7 PASS** |
| Adjacent auth/history/resume/admin filtered run | **18 PASS** (15 skipped by filter) |
| Desktop security unit subset | **16/16 PASS** |
| `pnpm typecheck` | **PASS** (38 tasks) |
| `pnpm lint` | **PASS** (38 tasks) |
| `pnpm db:check` | **PASS** |
| `pnpm test` | **PASS** (Turbo 38 tasks, ~12m21s) |
| `@project/api` in `pnpm test` | **222/222 PASS** (was 215; +7 adversarial suite) |
| `@project/config` in `pnpm test` | Includes new rate-limit config cases |
| `@project/desktop` in `pnpm test` | **200/200 PASS** |

---

## 7. Unexecuted / blocked scenarios

| Scenario | Reason |
| --- | --- |
| Full inbox password-reset E2E | Requires external mailbox infrastructure |
| Live Paddle / real customer IDs | Safety: live billing disabled |
| Desktop E2E packaging + hardware capture | Separate phase; OS intrusive |
| Redis unavailable rate-limit chaos | Out of scope beyond unit/integration |
| Exhaustive every-route unauthenticated matrix | Sampled representative protected routes; expand in later phases |
| Concurrent quota race stress | Partial coverage exists; not expanded here |

---

## 8. Remaining high-risk / blockers

1. Commercial free/pro matrix still unrestricted (`allowAllCapabilities`) — owner decision.  
2. Production billing not approved; live checkout must stay off.  
3. Ambient env can disable auth rate limits in non-production processes — operators must set env intentionally.  
4. Broader IDOR verbs (workspace detail, usage aggregates, nested admin paths) still worth expanding.  
5. Chaos / restore / live provider smoke remain separate.

---

## 9. Git status — no commit

HEAD remains `c2b7874`. No commit or push was created in Phase 3.
