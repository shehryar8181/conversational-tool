# ORVAYA Adversarial QA — Phase 7  
# Full End-to-End User Journeys, Cross-Application Integration, and Electron Desktop Validation

**Date:** 2026-10-18  
**Base HEAD:** `c2b7874` (`main`)  
**Git commit created this phase:** none  
**Working tree:** dirty (branding/UI + Phases 1–6 artifacts preserved)

Preserved prior artifacts under `docs/development/adversarial-qa/`:

- phase-1 through phase-6 reports (unchanged)
- **New:** `phase-7-full-e2e-desktop.md`, `phase-7-journey-matrix.json`

Evidence modes:

- **Browser E2E** — Playwright Chromium against real Next.js + Fastify + `*_test` Postgres  
- **Electron E2E** — Playwright `_electron` against built desktop + API with `E2E_FAKE_ASSISTANCE=1`  
- **WebSocket/API integration** — real protocol against disposable DB; deterministic fake AI providers  
- **Signed Paddle fixtures** — not live checkout or network billing  

This phase does **not** claim production readiness, live audio/provider validation, or commercial free/pro approval.

---

## 1. Working Tree Preservation

| Check | Result |
| --- | --- |
| HEAD | `c2b7874e85dd9e6c87fbabb3924552014a58a0af` |
| Branch | `main` |
| Commit | **none** |
| Destructive git ops | none |
| Branding/UI dirt | preserved |
| Phases 1–6 reports | preserved |

Phase 7 additive changes: new/extended E2E specs, one assistance integration regression, this report + journey matrix. No branding/UI redesign.

---

## 2. Actual Application and Route Inventory

### Web (`apps/web`)

| Area | Routes (representative) |
| --- | --- |
| Marketing | `/`, `/product`, `/how-it-works`, `/use-cases`, `/trust`, `/faq` |
| Auth | `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` |
| App shell | `/app` |
| Account | `/app/account`, `/profile`, `/security`, `/preferences`, `/professional-profile`, `/usage`, `/billing`, `/privacy` |
| Other | `/app/workspaces`, `/app/sessions`, `/app/devices` |

### Admin (`apps/admin`)

Protected under `/admin/*` after role grant; `/login`, `/access-denied`.

### Desktop (`apps/desktop`)

Electron main + Vite renderer; auth gate → assistant shell (listening, settings, profile). Assistance via realtime WebSocket to API.

### API

Better Auth, REST `/api/v1/*`, WebSocket `/api/v1/realtime`, Paddle webhooks, privacy jobs, metering/quotas/entitlements.

---

## 3. E2E Infrastructure and Coverage

Discovered and reused (not replaced):

| Surface | Config | Isolation |
| --- | --- | --- |
| Web | `apps/web/playwright.config.ts` | `*_test` DB via `ensure-test-db.mjs`; API+Next webServers |
| Admin | `apps/admin/playwright.config.ts` | same pattern; `grant-admin` helper |
| Desktop | `apps/desktop/playwright.config.ts` | API only + Electron launch; `E2E_FAKE_ASSISTANCE=1` |
| Docs | `docs/development/end-to-end-qa.md` | M57 conventions |

**New / strengthened specs:**

| Spec | Change |
| --- | --- |
| `apps/web/e2e/session-consistency.spec.ts` | **New** — portal/API agreement, sequential accounts, nested refresh, invalid login, empty register |
| `apps/web/e2e/preferences-privacy.spec.ts` | Export status after reload + deletion UI |
| `apps/admin/e2e/admin-access.spec.ts` | Admin nested refresh session survival |
| `apps/desktop/e2e/desktop-lifecycle.spec.ts` | **New** — invalid creds, settings persistence, relaunch after sign-out |
| `apps/api/test/integration/assistance.integration.test.ts` | Stale suggestion supersession under delayed generation |

Machine-readable inventory: `phase-7-journey-matrix.json`.

---

## 4. Authentication and Customer Portal Journeys

| Journey | Result | Evidence |
| --- | --- | --- |
| Register → navigate → sign out → protected redirect | PASS | account-portal, auth-session |
| Sign-in session survives reload/nav | PASS | auth-session |
| Account isolation A vs B | PASS | account-portal |
| Sequential A→sign-out→B same context | PASS | session-consistency (**new**) |
| Invalid credentials / missing register fields | PASS | session-consistency / account-portal |
| Password change + re-login | PASS | auth-session |
| Forgot-password UI (no inbox link) | PASS (partial) | auth-session — email link **BLOCKED** |
| Profile / prefs / sessions / devices / workspaces | PASS | account-portal, preferences-privacy |
| Nested route refresh + post-sign-out block | PASS | session-consistency |

---

## 5. Core AI Assistance Journey

Deepest safe path exercised: **authenticated WebSocket → transcription start → fake audio chunks → FakeLiveTranscriptionProvider finals → FakeConversationAssistanceService → suggestion messages**.

| Scenario | Result |
| --- | --- |
| Unauthenticated realtime rejected | PASS |
| Manual suggestion | PASS |
| Automatic requires disclosure | PASS |
| Automatic question → suggestion | PASS |
| Second distinct auto question | PASS |
| Incomplete turn awaits continuation | PASS |
| **Stale delayed request superseded by newer manual** | PASS (**new**) |

**Not claimed:** Electron UI showing the answer from a physical microphone, or live OpenAI.

Desktop E2E confirms shell reachability with fake assistance API enabled; listening/answer UI with injected transcript remains **BLOCKED** for full desktop orchestration (no production-safe mic bypass added).

---

## 6. WebSocket and Realtime Behavior

| Scenario | Spec | Result |
| --- | --- | --- |
| Auth / origin / protocol / connection limits | realtime.integration | PASS (4) |
| Assistance lifecycle + stale discard | assistance.integration | PASS (7) |

Reconnect/listener-multiplication stress beyond existing limits: deferred as INFO (Phase 8 capacity).

---

## 7. Electron Desktop E2E

| Scenario | Result | Mode |
| --- | --- | --- |
| Launch → API sign-in → shell → settings → sign-out | PASS | Real Electron process |
| Invalid credentials hide shell | PASS (**new**) | Real Electron |
| Settings style persistence open/close | PASS (**new**) | Real Electron + local prefs |
| Sign-out then fresh window stays on auth gate | PASS (**new**) | Real Electron relaunch |

Physical mic / system audio / screen picker: **BLOCKED**.  
Packaged installer / updates: **SKIPPED** (out of scope).

---

## 8. Screen and Multilingual Journeys

| Area | Result |
| --- | --- |
| Screen vision E2E | **BLOCKED** — no safe host-capture E2E; Phase 4 unit/integration retained |
| Multilingual full E2E | **BLOCKED** for translation accuracy; settings language controls reachable in desktop settings shell; provider accuracy not asserted |
| Language barrier flag denial | Covered earlier (Phase 6 feature-flags API) |

---

## 9. Usage, Entitlement, Customer/Admin Integration

| Journey | Result |
| --- | --- |
| Fresh user usage page shows `default` policy + 0 attempts matching API | PASS (browser+API cookies) |
| Admin login + users search; non-admin denied; anonymous redirect | PASS |
| Admin nested `/admin/users` refresh | PASS (**new**) |
| Commercial allowAllCapabilities default/pro | Unchanged commercial blocker (INFO) |

---

## 10. Paddle and Privacy Workflows

| Journey | Result | Mode |
| --- | --- | --- |
| Billing UI no-subscription / checkout unavailable | PASS | Browser E2E |
| Checkout authz, signed webhooks, portal IDOR, concurrent storm | PASS (19) | Fixture integration |
| Privacy export request + reload persistence (UI) | PASS | Browser E2E |
| Privacy export/deletion job lifecycle | PASS (8) | Disposable PG |
| Live Paddle charges | **BLOCKED** | Safety |

---

## 11. Failure-Injection Results

| Failure | Level | Result |
| --- | --- | --- |
| Invalid auth / missing fields | Browser E2E | PASS |
| API 401 after sign-out | Browser E2E | PASS |
| Stale assistance superseded | WS integration | PASS |
| Checkout uncertain timeout (no blind retry) | API fixture | PASS |
| Unconfigured Paddle checkout | API + UI | PASS |
| Privacy export failed resurrection | DB integration | PASS |
| Shared Compose process-kill | — | **BLOCKED** (shared infra) |
| Metering fail-open after AI success | — | Documented Phase 6; not flipped |

---

## 12. Confirmed Defects and Fixes

### DEF-P7-01 — LOW — Test harness assertion (fixed)

| Field | Detail |
| --- | --- |
| Subsystem | Web privacy E2E |
| Issue | Assertion used `getByRole('heading', { name: 'Delete account' })` but `CardTitle` is not exposed as a heading |
| Expected | Stable assertion of deletion UI |
| Actual | False failure on otherwise correct page |
| Fix | Assert exact text + destructive button |
| Regression | preferences-privacy E2E PASS |

No product CRITICAL/HIGH defects confirmed in Phase 7 journeys.

Stale-assistance supersession verified as working (regression added); not a new product bug.

---

## 13. Automated Validation Results

```text
pnpm web:test:e2e
→ exit 0 | 18 passed

pnpm admin:test:e2e
→ exit 0 | 4 passed

pnpm test:e2e:desktop
→ exit 0 | 4 passed (after desktop build)

pnpm --filter @project/api exec vitest run \
  test/integration/assistance.integration.test.ts
→ exit 0 | 7 passed

pnpm --filter @project/api exec vitest run \
  test/integration/realtime.integration.test.ts \
  test/integration/paddle-billing.integration.test.ts \
  test/integration/paddle-subscription-lifecycle.integration.test.ts
→ exit 0 | 23 passed

pnpm --filter @project/db exec vitest run \
  src/privacy/privacy-lifecycle.integration.test.ts
→ exit 0 | 8 passed

pnpm --filter @project/api typecheck → exit 0
pnpm --filter @project/db typecheck → exit 0
pnpm db:check → exit 0
```

**Focused Phase 7 aggregate (E2E + listed integrations):**  
18 + 4 + 4 + 7 + 23 + 8 = **64 passed**.

Full monorepo `pnpm test` / `pnpm lint` not re-run end-to-end (bounded Phase 7 validation).

---

## 14. Live/Hardware/External Tests Skipped or Blocked

| Item | Status | Prerequisite |
| --- | --- | --- |
| Physical microphone / system audio | BLOCKED | Hardware + safe capture harness |
| OS screen picker / live vision | BLOCKED | Isolated capture source |
| Live OpenAI | SKIPPED | Cost/safety; fakes used |
| Password-reset email link completion | BLOCKED | Inbox/link oracle with `EMAIL_TRANSPORT=memory` |
| Live Paddle checkout/charges | BLOCKED | Production billing unapproved |
| Shared Compose chaos kill | BLOCKED | Isolation risk |
| Packaged installer E2E | SKIPPED | Phase/release scope |
| Full `pnpm test` monorepo | SKIPPED | Focused suites after changes |

---

## 15. Remaining Risks

1. Desktop full assistance loop (listen → transcript → answer in UI) still lacks a production-safe inject path for E2E.  
2. Cross-app eventual consistency (desktop history → web sessions list) not fully journey-tested beyond session cookie identity.  
3. Metering fail-open and commercial `allowAllCapabilities` remain open product decisions.  
4. Email-verification/reset complete journeys need test-mail oracle.  
5. Passing E2E ≠ launch readiness.

---

## 16. QA Artifact Path

- `docs/development/adversarial-qa/phase-7-full-e2e-desktop.md`  
- `docs/development/adversarial-qa/phase-7-journey-matrix.json`

---

## 17. Git Status — No Commit

HEAD remains `c2b7874e85dd9e6c87fbabb3924552014a58a0af`.  
Working tree remains dirty.  
**No commit, push, deploy, live charge, or production approval change.**

### Acceptance checklist

- [x] Dirty tree + prior QA preserved  
- [x] E2E infra and routes inspected  
- [x] Auth/session journeys tested  
- [x] Customer portal journeys tested  
- [x] Core assistance deepest safe path tested (WS + fakes)  
- [x] Realtime/WebSocket coverage strengthened  
- [x] Electron startup/auth/settings/shutdown covered  
- [x] Simulated vs physical audio clearly distinguished  
- [x] Usage/entitlement portal↔API agreement tested  
- [x] Paddle fixtures without live charges  
- [x] Privacy export/deletion covered (UI + job)  
- [x] Representative failure journeys tested  
- [x] Test assertion defect fixed; product regressions added  
- [x] Commands/counts documented  
- [x] Phase 7 report + matrix recorded  
- [x] No commit/deploy/live billing  
