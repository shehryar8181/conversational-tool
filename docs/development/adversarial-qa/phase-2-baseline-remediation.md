# ORVAYA Adversarial QA — Phase 2 Baseline Remediation

**Date:** 2026-10-17  
**Base HEAD:** `c2b7874` (`main`)  
**Git commit created this phase:** none  
**Working tree:** left dirty (pre-existing branding/UI + Phase 1 artifacts preserved)

Phase 1 artifacts remain intact:

- `docs/development/adversarial-qa/phase-1-baseline.md`
- `docs/development/adversarial-qa/phase-1-scenario-matrix.md`
- `docs/development/adversarial-qa/phase-1-inventory.json`

This phase restores the automated baseline failures reported in Phase 1. It does **not** claim launch readiness.

---

## 1. Working Tree Preservation

Before edits: `git status --short` showed a large dirty branding/UI tree plus Phase 1 QA docs (~127 porcelain lines at end of phase).

Safety actions taken:

- No `git reset`, `git clean`, stash, checkout revert, commit, or push.
- Unrelated branding/CSS/visual work left in place.
- Phase 2 changes limited to defect remediation, shell CSS required for branded class names already referenced by components, and focused test hardening.

---

## 2. DEF-P1-02 — Authentication Rate Limiting

| Field | Value |
| --- | --- |
| Severity (Phase 1) | HIGH |
| Classification | **Environment / test-harness defect** (not a Better Auth middleware logic bug when enabled) |
| Status | **Fixed** |

### Reproduction

```text
pnpm --filter @project/api exec vitest run test/integration/auth.integration.test.ts -t "rate-limits repeated failed sign-ins"
```

Before fix (isolated):

- Statuses: `[401,401,401,401,401,401]` — no `429`
- `app().config.auth.rateLimitEnabled === false`
- `auth_rate_limits` rows: `[]`
- Shell ambient: `AUTH_RATE_LIMIT_ENABLED=false` (also used by Playwright webServer configs)

### Root cause

1. Ambient process env had `AUTH_RATE_LIMIT_ENABLED=false`.
2. `dotenv` does not override existing env vars.
3. `apps/api/test/helpers/load-test-env.ts` used `??=`, so ambient `false` poisoned the harness.
4. Auth integration overrides tightened window/max but did not force `rateLimitEnabled: true`.
5. Better Auth skips rate limiting when `enabled` is false → six failed sign-ins never create counters and never return 429.

Production wiring (when enabled) is intact: database storage (`auth_rate_limits`), custom rule `/sign-in/email`, Fastify adapter forwards Better Auth responses including 429.

### Fix (test harness + regression assertions)

| File | Change type |
| --- | --- |
| `apps/api/test/helpers/load-test-env.ts` | **Test harness** — force `AUTH_RATE_LIMIT_ENABLED='true'` (same pattern as trusted origins). Suites that need limits off still pass `authConfig.rateLimitEnabled: false`. |
| `apps/api/test/integration/auth.integration.test.ts` | **Test** — set `rateLimitEnabled: true`; assert 401 vs 429; assert DB counters; assert a different account cannot evade the shared IP/path bucket. |

No production rate-limit threshold was invented or disabled.

### After

- Focused rate-limit test: **PASS**
- Full auth integration file: **16/16 PASS**
- Full `@project/api` suite: **215/215 PASS**

---

## 3. DEF-P1-01 — Desktop SignInForm

| Field | Value |
| --- | --- |
| Severity (Phase 1) | MEDIUM |
| Classification | **Non-reproducible** against current branded UI (no code change required) |
| Status | **Recovered / green** |

### Investigation

- Current `SignInForm` submit control accessible name remains `Sign in` (`ArrowRight` is `aria-hidden`).
- Labels `Email` / `Password` and pending `Signing in…` match existing tests.

### Evidence

```text
pnpm --filter @project/desktop exec vitest run src/renderer/features/auth/components/sign-in-form.test.tsx
```

- Run 1: **4/4 PASS** (~14.9s)
- Run 2: **4/4 PASS** (~10.3s)
- Full desktop suite in `pnpm test`: **200/200 PASS** (Phase 1 was 199 pass + 1 fail)

No test timeout reproduced. No assertion weakened. No branding reverted.

---

## 4. DEF-P1-03 — Web Sign-Out E2E

| Field | Value |
| --- | --- |
| Severity (Phase 1) | MEDIUM |
| Classification | **Confirmed production-shell defect** (missing CSS for branded shell classes) + focused E2E hardening |
| Status | **Fixed** |

### Root cause

Branded `protected-app-shell` / `app-nav` / `app-topbar` reference `.app-shell`, `.app-sidebar`, `.app-topbar`, `.app-main`, `.app-scrim`, `.app-nav-*`, but those rules were absent from `apps/web/src/styles/globals.css`.

Without off-canvas behavior:

- Sidebar stayed in normal flow at narrow viewports.
- Topbar (`lg:hidden`) Sign out and nav Sign out were both visible → Playwright strict-mode duplicate.

### Fix

| File | Change type |
| --- | --- |
| `apps/web/src/styles/globals.css` | **Application** — add authenticated shell CSS (drawer off-canvas, scrim, nav items), matching existing class names. |
| `apps/web/src/components/navigation/app-topbar.tsx` | **Application** — hide topbar Sign out while drawer is open (avoid duplicate while menu open). |
| `apps/web/e2e/marketing-responsive.spec.ts` | **Test** — wait for `data-open`, exact Account link, `waitForURL`, assert single Sign out after drawer closes. |

Sign-out semantics unchanged (existing `useSignOut` / Better Auth client).

### After

```text
pnpm --filter @project/web exec playwright test e2e/marketing-responsive.spec.ts -g "narrow viewport"
```

**PASS** (exit 0).

---

## 5. DEF-P1-04 — Admin Users Navigation

| Field | Value |
| --- | --- |
| Severity (Phase 1) | MEDIUM |
| Classification | **Confirmed test/selector ambiguity + application hardening** around duplicate AdminNav mounts |
| Status | **Fixed** |

### Investigation

- Route `/admin/users` exists (`apps/admin/src/app/(protected)/admin/users/page.tsx`).
- Nav item href is `routes.users` → `/admin/users`.
- Desktop sidebar `AdminNav` is correct; mobile `Sheet` also mounts `AdminNav`, which can compete for the same accessible name `Users`.

### Fix

| File | Change type |
| --- | --- |
| `apps/admin/src/components/navigation/admin-topbar.tsx` | **Application** — mount `SheetContent` / drawer `AdminNav` only while `drawerOpen` so closed sheet content cannot compete with the sidebar. |
| `apps/admin/e2e/admin-access.spec.ts` | **Test** — click Users inside `complementary` named `Administration`; longer URL timeout. |

Authorization behavior unchanged (denial + anonymous redirect tests still pass).

### After

```text
pnpm --filter @project/admin exec playwright test e2e/admin-access.spec.ts
```

**3/3 PASS** (Users directory, denial, anonymous).

---

## 6. Entitlement Enforcement Observations

SEC-P1-05 remains a **commercial readiness blocker**, not silently reclassified.

Observed (code review; no new free/paid matrix invented):

- `DEFAULT_ENTITLEMENT_POLICY` and `PRO_ENTITLEMENT_POLICY` both set `allowAllCapabilities: true` with empty quotas (`packages/billing/src/entitlement-policy.ts`).
- `assessCommercialEntitlementReadiness` explicitly detects `defaultEqualsProCapabilities` (`packages/billing/src/commercial-plan-matrix.ts`).
- Capability checks use server-side `capabilityIsAllowed(policy, capability)`; plan identity is not accepted solely from untrusted client bodies in the entitlement policy module.
- `TEST_RESTRICTED_ENTITLEMENT_POLICY` remains the enforcement fixture for automated tests.
- Production billing remains **NOT_APPROVED**; live checkout stayed disabled.

No commercial split implemented this phase.

---

## 7. Changes and Regression Tests

### Application code

- `apps/web/src/styles/globals.css` — app shell CSS for branded class names
- `apps/web/src/components/navigation/app-topbar.tsx` — conditional mobile Sign out
- `apps/admin/src/components/navigation/admin-topbar.tsx` — conditional Sheet nav mount

### Test / harness code

- `apps/api/test/helpers/load-test-env.ts`
- `apps/api/test/integration/auth.integration.test.ts`
- `apps/web/e2e/marketing-responsive.spec.ts`
- `apps/admin/e2e/admin-access.spec.ts`

### Not changed

- Auth rate-limit production thresholds
- Billing approval flags / live Paddle
- Branding redesign beyond functional shell CSS required by existing class names

---

## 8. Full Baseline Test Results

| Check | Result | Notes |
| --- | --- | --- |
| `pnpm typecheck` | **PASS** | Turbo 38 successful tasks |
| `pnpm lint` | **PASS** | Turbo 38 successful tasks |
| `pnpm db:check` | **PASS** | exit 0 |
| `pnpm test` | **PASS** | Turbo 38 successful; ~10m31s |
| `@project/api` tests | **215 passed** | Was 214 pass / 1 fail in Phase 1 |
| `@project/web` unit | **36 passed** | |
| `@project/admin` unit | **14 passed** | |
| `@project/desktop` unit | **200 passed** | Was 199 pass / 1 fail |
| Web E2E (marketing-responsive) | **PASS** | Focused failing case + suite file |
| Admin E2E (`admin-access`) | **3/3 PASS** | |
| Strict billing validation | **NOT re-run as approval gate** | Still expected NOT_APPROVED |
| Desktop E2E | **SKIPPED** | Separate phase |
| Live Paddle | **SKIPPED** | Safety |

Passing local baseline tests is **not** proof ORVAYA is launch-ready.

---

## 9. Remaining Risks and Blockers

Still open / out of Phase 2 scope:

- SEC-P1-05 / M61: `default` ≡ `pro` unrestricted capabilities — commercial matrix decision required
- Production billing approval false; live checkout disabled
- Redis/PostgreSQL chaos, backup restore drills
- Live mic/screen/provider smoke; adversarial resume corpus
- Concurrent quota / out-of-order Paddle webhooks
- Inbox password-reset full E2E; desktop terminate-during-capture
- Domain/DNS/TLS, Authenticode, legal/privacy review, cutover authorization
- Ambient shell `AUTH_RATE_LIMIT_ENABLED=false` can still disable local API processes that inherit it (dotenv will not override). Deploy/runtime must set the intended value explicitly. Test harness now forces enable for API tests.

---

## 10. QA Artifacts

| Artifact | Role |
| --- | --- |
| `phase-1-baseline.md` | Unmodified Phase 1 record |
| `phase-1-scenario-matrix.md` | Unmodified |
| `phase-1-inventory.json` | Unmodified |
| `phase-2-baseline-remediation.md` | This report |

---

## 11. Git Status — No Commit

- HEAD remains `c2b7874`.
- No commit created in this phase.
- Working tree remains dirty with pre-existing branding/UI changes plus Phase 1/2 QA docs and remediation edits.

### Acceptance checklist

- [x] Dirty tree protected  
- [x] Failures reproduced or carefully investigated  
- [x] Auth rate-limit real defect path fixed (harness/env poisoning)  
- [x] Desktop SignInForm diagnosed (non-reproducible; suite green)  
- [x] Web Sign-out E2E diagnosed and fixed  
- [x] Admin Users navigation diagnosed and fixed  
- [x] Regression tests added/corrected  
- [x] Focused + broader baselines rerun where supported  
- [x] Remaining risks documented  
- [x] Branding preserved (functional shell CSS only where class names already existed)  
- [x] No unauthorized production ops / live billing  
- [x] Phase 2 evidence recorded  
- [x] No Git commit  
