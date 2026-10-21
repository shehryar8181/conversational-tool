# ORVAYA adversarial QA — Phase 1 baseline

**Generated:** 2026-10-17 (local Windows baseline)  
**HEAD at assessment:** `c2b7874e85dd9e6c87fbabb3924552014a58a0af` (`chore: complete gated production cutover`)  
**Branch:** `main` tracking `origin/main`  
**Git commit created by this phase:** none  

This report is evidence from executed commands and repository inspection. Local PASS does not imply production launch approval.

## 1. Repository state

| Item | Evidence |
| --- | --- |
| Working tree | **Dirty** — large uncommitted branding/UI redesign across `apps/web`, `apps/admin`, `apps/desktop` (+ `docs/brand/`, lockfile). Preserve; do not reset. |
| Apps | `api`, `web`, `admin`, `desktop`, `worker` |
| Packages | `ai`, `auth`, `billing`, `config`, `db`, `feature-flags`, `models`, `notifications`, `prompts`, `queue`, `realtime`, `redis`, `telemetry`, `types`, `ui`, `validation` |
| Package manager | `pnpm@10.17.1`, Node `>=24.12.0`, Turbo |
| Infra | `pnpm infra:health` **PASS** (Postgres + Redis healthy) |
| CI | `.github/workflows/ci.yml` — lint, typecheck, `pnpm test`, web+admin E2E, compose/config fixture, build |
| Test files (approx.) | ~229 `*.test.ts(x)`, ~37 `*.integration.test.ts`, 7 Playwright `*.spec.ts` |
| M61/M62 artifacts | Regenerated under `infrastructure/ops/readiness-results/` (gitignored) |

## 2. Baseline test results

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm infra:health` | **PASS** | Local Docker Postgres/Redis |
| `pnpm typecheck` | **PASS** | 38/38 Turbo tasks |
| `pnpm lint` | **PASS** | Max warnings 0 |
| `pnpm db:check` | **PASS** | Drizzle migration journal OK |
| `pnpm prod:compose:config` | **PASS** | `docker-compose.production.yml` valid |
| `pnpm test` (Turbo) | **FAIL** | Failed: `@project/desktop#test` (1 timeout). Many packages cached PASS; API may not have finished in this Turbo run |
| `pnpm --filter @project/api test` | **FAIL** | 214 passed, **1 failed**: auth sign-in rate limit |
| `pnpm --filter @project/web test` | **PASS** | 36 tests |
| `pnpm --filter @project/admin test` | **PASS** | 14 tests |
| `pnpm --filter @project/desktop test` | **FAIL** | 199 passed, **1 failed**: `sign-in-form.test.tsx` timeout (5s) |
| `pnpm test:e2e` (web then admin) | **FAIL** at web | Web: **12 passed, 1 failed** (duplicate Sign out). Admin suite not reached by chained command |
| `pnpm admin:test:e2e` | **FAIL** | **2 passed, 1 failed**: admin Users nav click stayed on `/admin` (expected `/admin/users`) — likely branding nav rewrite |
| `pnpm billing:validate:strict` | **FAIL / NOT_APPROVED** | Expected: `productionBillingApproved: false`; live/sandbox probes SKIPPED |
| `pnpm cutover:preflight` | *(safe Phase A; see M62)* | Phase B must remain refused while M61 false |
| `pnpm test:e2e:desktop` | **SKIPPED** this phase | Recommended Phase 7; long build |
| Live Paddle / DNS / deploy | **NOT EXECUTED** | Safety constraint |

### Confirmed automated failures (this run)

1. **Desktop unit — `SignInForm` submit path timeout**  
   - File: `apps/desktop/src/renderer/features/auth/components/sign-in-form.test.tsx`  
   - Symptom: `Test timed out in 5000ms` waiting for submit/alert after typing credentials.  
   - Context: Uncommitted branded SignInForm (icon inside submit button, layout rewrite).  
   - Severity: **MEDIUM** (test/UI sync) until reproduced as product auth breakage.  
   - Impact: Blocks green desktop unit suite / `pnpm test`.

2. **API integration — sign-in rate limiting**  
   - File: `apps/api/test/integration/auth.integration.test.ts` → `rate-limits repeated failed sign-ins`  
   - Expected: HTTP 429 within 6 wrong-password attempts.  
   - Actual: `limited === false` (no 429).  
   - Severity: **HIGH** if reproducible in isolation (auth abuse control). Treat as **confirmed failing regression** in this baseline; may be flake/config/race — Phase 2 must re-run in isolation.  
   - Config path: Better Auth `rateLimit` via `@project/auth` (`rateLimitSignInMax` / window).

3. **Web E2E — narrow viewport Sign out**  
   - File: `apps/web/e2e/marketing-responsive.spec.ts`  
   - Symptom: Playwright strict-mode: `getByRole('button', { name: 'Sign out' })` matches **2** elements (banner + nav) after branding nav.  
   - Severity: **LOW–MEDIUM** (test debt / a11y duplicate controls). Auth journeys otherwise passed.

4. **Admin E2E — Users navigation**  
   - File: `apps/admin/e2e/admin-access.spec.ts`  
   - Symptom: After clicking Users link, URL remained `http://localhost:3020/admin` (expected `/admin/users`). Denial paths for non-admin/anonymous **passed**.  
   - Severity: **MEDIUM** (admin UX/routing regression vs uncommitted nav redesign, or selector ambiguity).  

## 3. Subsystem coverage (summary)

| Area | Existing coverage | Major gaps |
| --- | --- | --- |
| Auth / sessions | API integration + web E2E auth-session/account-portal | Rate-limit reliability; inbox password-reset link; concurrent sessions matrix |
| AI core | Large `@project/ai` unit suite (254); API assistance/transcription with fakes | Live provider smoke; cancel/timeout after upstream accept; cost under concurrent load |
| Desktop audio/screen | Unit + IPC security source tests; E2E auth shell only | Real mic/screen; disconnect mid-capture; shutdown during generation |
| Sessions / history | API conversation-history integration; desktop session unit | Stale async answer races; multi-tab; rapid Q while generating |
| Multilingual / language barrier | AI policy tests + API language-barrier integration (fakes) | Unsupported language UX; mixed-language; live translation failure |
| Resume / profile | Resume import integration + conflict unit | Malware/oversized file; prompt injection via resume text |
| API / DB / Redis / jobs | Broad M56 integration set (28 API integration files) | Mid-migration failure; Redis drop mid-job; connection pool exhaustion |
| Portal / admin | Web account E2E; admin-access E2E; admin API integration | Direct API IDOR matrix beyond existing; pagination edge; admin audit integrity under concurrency |
| Quotas / flags | entitlements-quotas + feature-flags integration | Concurrent quota race; flag invalid JSON; subscription vs admin grant composition stress |
| Paddle billing | Unit + 2 API integration suites + billing E2E (unconfigured) | Sandbox network (opt-in); live read-only (blocked); commercial matrix |
| Privacy / release | Privacy lifecycle DB integration; cutover/billing validators | Disposable restore drill; Authenticode; formal legal review |

Detailed inventory: `phase-1-inventory.json`.  
Worst-case matrix: `phase-1-scenario-matrix.md`.

## 4. Security findings (first pass)

| ID | Severity | Status | Finding |
| --- | --- | --- | --- |
| SEC-P1-01 | HIGH | Confirmed failing test | Sign-in rate-limit expectation not met in API integration run — verify Better Auth rate-limit wiring / test isolation before launch |
| SEC-P1-02 | INFO | Verified by code + unit | Electron `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` enforced (`browser-window-security.test.ts`) |
| SEC-P1-03 | INFO | Verified by code | Live checkout requires dual env attestation + commercial matrix re-check (`paddle-billing-config`, checkout-service) |
| SEC-P1-04 | MEDIUM | Risk (unverified exploit) | Dirty branding tree introduces duplicate Sign-out controls — not an auth bypass by itself; tighten selectors/unique labels |
| SEC-P1-05 | HIGH | Known blocker (not new) | `default`/`pro` entitlements both unrestricted — paid product value not commercially differentiated (M61) |
| SEC-P1-06 | INFO | Coverage gap | No automated adversarial IDOR suite beyond account-isolation E2E + ownership filters in billing |

No secrets printed. No production systems attacked.

## 5. Production and billing blockers (unchanged)

From authoritative M61/M62 tooling (this run / prior artifact semantics):

- `productionBillingApproved: false`
- Commercial free/paid matrix missing / capability gap
- Live `PADDLE_LIVE_*` not validated
- Domain/DNS/TLS, Authenticode, email deliverability, formal ToS/privacy legal review, backup restore drill — operator BLOCKED
- Public cutover **must not** proceed

## 6. Recommended Phase 2

1. Fix/quarantine desktop `SignInForm` unit timeout against branded UI (or increase timeout + role query for icon button).  
2. Isolate and fix or document AUTH sign-in rate-limit failure (HIGH).  
3. Fix web E2E Sign-out selector for duplicate buttons.  
4. Fix admin Users navigation E2E (routing or selector) against branded admin nav.  
5. Re-run `pnpm test` + `pnpm test:e2e` + `pnpm admin:test:e2e` (+ desktop E2E) to green.  
6. Expand unit/integration for quota races + webhook ordering — close remaining HIGH gaps from scenario matrix.  
7. Do **not** invent commercial matrix or enable live checkout.

## 7. Artifacts

| Path | Purpose |
| --- | --- |
| `docs/development/adversarial-qa/phase-1-baseline.md` | This report |
| `docs/development/adversarial-qa/phase-1-scenario-matrix.md` | Worst-case scenarios |
| `docs/development/adversarial-qa/phase-1-inventory.json` | Machine-readable coverage inventory |
| `infrastructure/ops/readiness-results/paddle-billing-validation.json` | Regenerated M61 (gitignored) |

## 8. Explicit non-claims

- Product is **not** production-ready.  
- Local green typecheck/lint ≠ launch approval.  
- E2E PASS journeys used fakes / unavailable email / no live AI.  
- No Git commit was created for Phase 1.
