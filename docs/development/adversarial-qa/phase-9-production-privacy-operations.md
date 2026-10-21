# ORVAYA Adversarial QA — Phase 9  
# Production Readiness, Security Operations, Privacy, Disaster Recovery, Release Integrity, and Launch-Blocker Verification

**Date:** 2026-10-18  
**Base HEAD:** `c2b7874e85dd9e6c87fbabb3924552014a58a0af` (`main`)  
**Git commit created this phase:** none  
**Working tree:** dirty (branding/UI + Phases 1–8 artifacts preserved)  
**Public cutover / live billing / DNS / Authenticode publish:** **not performed**

Preserved prior artifacts under `docs/development/adversarial-qa/` (phase-1 … phase-8).  
**New:** `phase-9-production-privacy-operations.md`, `phase-9-launch-blocker-register.json`.

This phase prepares a factual production decision. It does **not** authorize launch.

Evidence modes:

- Source inspection of config/guards/billing/cutover/privacy/desktop packaging  
- Local unit + disposable `*_test` / `*_restore` integration tests  
- Safe M61 strict billing + M62 Phase A/B preflight (no Phase B execution)  
- Idempotent production compose config check (fixture env)  
- Operator-owned `.env.production` absent → config check correctly fails  

---

## 1. Working Tree Preservation

| Check | Result |
| --- | --- |
| HEAD | `c2b7874e85dd9e6c87fbabb3924552014a58a0af` |
| Branch | `main` |
| Commit / push / deploy | **none** |
| Destructive git (`reset` / `clean` / stash) | none |
| Phases 1–8 QA docs | preserved |
| Dirty paths (approx.) | ~164 short-status lines (branding/UI + QA + Phase 9 edits) |

Phase 9 code/doc edits (non-branding):

- `scripts/m62-cutover-preflight.mjs` — G09 accepts disposable drill evidence JSON  
- `packages/db/src/testing/backup-restore.integration.test.ts` — writes `backup-restore-drill.json`  
- `docs/operations/incident-runbook.md` — metering-gap operator section  
- This report + blocker register  

---

## 2. Production Configuration and Secrets

### Architecture (verified in repo)

| Surface | Path / mechanism |
| --- | --- |
| Env template | `.env.production.example` (untracked real file expected as `.env.production`) |
| Production config validator | `infrastructure/ops/validate-production-config.mjs` via `pnpm prod:config:check` |
| Production Compose | `docker-compose.production.yml` via `pnpm prod:compose:config` |
| Backup / restore CLI | `pnpm prod:backup` / `pnpm prod:restore` |
| Auth / production guards | `@project/config` (`auth-config`, `production-guards`) |
| Billing gates | `scripts/paddle-billing-validate.mjs` (M61) |
| Cutover gates | `scripts/m62-cutover-preflight.mjs` (M62) |
| Desktop packaging | `apps/desktop/electron-builder.yml` (unsigned by design) |

### Configuration matrix (summary)

| Setting / control | Classification | Evidence |
| --- | --- | --- |
| `.env.production` | **Required but missing** | `Test-Path` false; `prod:config:check` exit **9** |
| `.env.production.example` | Present (placeholders) | Exists; not valid for live prod |
| `NODE_ENV=production` guards | Implemented | `production-guards.test.ts` PASS |
| `BETTER_AUTH_SECRET` / URL / cookies | Required in prod | Template + config schema; values not printed |
| `DATABASE_URL` / Redis / queue prefix | Required | Template; wrong/missing fail validation |
| Live Paddle credentials | Missing / external | G05 BLOCKED |
| Dual live-checkout flags | Present unset (safe) | G04 PASS while M61 false |
| Email SMTP / non-memory transport | Required in prod | Template; memory rejected by guards |
| Client `NEXT_PUBLIC_*` | Public identifiers only (by design) | No private Paddle API/webhook secrets in client packages inspected for this phase |
| Electron `files` excludes | `.env*`, maps, `src` | `electron-builder.yml` |
| Secret values in this report | **Never printed** | — |

### Commands

```text
pnpm prod:config:check
→ ELIFECYCLE exit 9 — .env.production: not found
Classification: PASS (validator correctly refuses) / BLOCKED (operator must provision secrets)

pnpm prod:compose:config
→ exit 0 — docker-compose.production.yml is valid
Classification: PASS (fixture-safe render)
```

**Verdict:** Production configuration **instrumentation is present and fails closed** when the real env file is absent. Operator secret provisioning and external origin values remain **BLOCKED_EXTERNAL_PREREQUISITE**.

---

## 3. Security Guardrails

| Control | Status | Evidence |
| --- | --- | --- |
| Production auth / cookie / origin validation | Implemented + unit tested | `packages/config` `auth-config.test.ts` (9) |
| Production guards (unsafe defaults) | Implemented + unit tested | `production-guards.test.ts` (3) |
| Live checkout cannot self-approve | Enforced | G04 PASS; dual flags required with M61 |
| M61 `productionBillingApproved` remains false | Enforced | Strict billing `NOT_APPROVED` / `gatePassed: false` |
| Commercial matrix incomplete blocks approval | Enforced | A06 / G03 BLOCKED |
| Webhook signature / admin authz / IDOR | Prior phases + billing unit/integration | A01–A04 PASS in preflight |
| `E2E_FAKE_ASSISTANCE` / fake engines | Non-prod E2E path (Phase 7/8) | Not enabled as production default |
| Phase B cutover refusal | Enforced | `--phase=b` → `phaseBExecuted: false`, G12 BLOCKED |

No security control was weakened to obtain a green launch signal.

---

## 4. Observability and Incident Response

| Capability | Assessment |
| --- | --- |
| Liveness / readiness | Implemented (`/health/live`, `/health/ready` covered in prior integration) |
| Structured logging + redaction | Present in API bootstrap (`redact` paths) |
| Correlation IDs | Request context plugin + metering/billing/AI paths |
| Metering gap signal | `ai-usage-metering-gap` + runbook section (Phase 9) |
| External alert destination / on-call routing | **Not configured / not verified** → launch prerequisite |
| Production APM dashboards | **Not verified** |

Runbook: `docs/operations/incident-runbook.md` (Postgres, Redis, metering gap, auth, privacy, updater, billing containment, backup/restore). Commands referenced are real repo scripts.

**Verdict:** Local observability primitives are **IMPLEMENTED**; production alert delivery is **BLOCKED_EXTERNAL_PREREQUISITE**.

---

## 5. Backup, Restore, and Disaster Recovery

| Capability | Status |
| --- | --- |
| Logical `pg_dump` / `pg_restore` tooling | Implemented (`prod:backup` / `prod:restore`) |
| Disposable restore drill | **PASS** — marker verified into `conversational_tool_p5_restore` |
| Evidence artifact | `infrastructure/ops/readiness-results/backup-restore-drill.json` (`status: PASS`, `notProduction: true`) |
| M62 G09 | **PASS** after evidence present (still notes offsite/PITR separately) |
| Offsite / separate-account storage | **NOT CONFIGURED** |
| Backup encryption at rest (prod) | **NOT VERIFIED** |
| PITR / WAL archiving | **NOT CONFIGURED / NOT TESTED** |
| Redis / job-state restore | Not a full DB substitute; document as ops gap |
| Contractual RPO/RTO | **None documented** — do not invent; owner must approve candidates |

Drill command:

```text
pnpm --filter @project/db exec vitest run src/testing/backup-restore.integration.test.ts
→ exit 0 | 1 passed (~2.4–3.2s test body)
```

**Verdict:** Disposable logical restore is **VALIDATED AGAINST DISPOSABLE INFRASTRUCTURE**. Production DR (offsite, PITR, retention SLAs) remains **BLOCKED**.

---

## 6. Privacy, Retention, Export, and Deletion

### Data categories (code-confirmed, high level)

| Category | Store | Export | Deletion | Notes |
| --- | --- | --- | --- | --- |
| Account / profile | Postgres | Allowlisted | Anonymize + purge linked | Privacy lifecycle tests |
| Sessions / devices | Postgres | Per policy | With account | Auth tables |
| Conversation / transcripts | Postgres | Allowlisted | Purged on deletion | Caps from M53 |
| AI responses | Postgres | Allowlisted | Purged | — |
| Resume / professional context | Postgres (+ artifacts) | Allowlisted | Purged | — |
| Usage / metering | Postgres + queue | Aggregates / events per allowlist | Retention jobs | Fail-open gap separate |
| Billing / subscription metadata | Postgres | Limited | Retain as required for audit/billing | Webhook events |
| Audit / security events | Postgres | Not customer-secret dump | Retained on delete | Explicit retention of audits |
| Export artifacts | Object/DB per impl | Owner-only | Expire via cleanup | Cross-account rejected |
| Logs / job payloads | App logs / Redis jobs | N/A | Ops retention | Avoid secrets in templates |
| Temp audio/image | Ephemeral / feature paths | Not assumed durable | Cleanup policies | Hardware not retested |

### Tests re-run (Phase 9)

```text
pnpm --filter @project/db exec vitest run src/privacy/privacy-lifecycle.integration.test.ts
→ exit 0 | 8 passed
  - allowlisted export without secrets
  - cross-account export rejected
  - delete + anonymize + retain audits
  - export retention expiry
  - failed export not resurrected
  - deletion redelivery idempotent
  - concurrent deletion serialized
  - personalization-off ≠ deletion
```

**Legal compliance:** **not claimed**. Formal privacy/ToS approval remains owner/counsel (**BLOCKED_OWNER_DECISION** / external).

---

## 7. Email and Account Recovery

| Item | Status |
| --- | --- |
| Transports / templates | Implemented (memory rejected in production) |
| Verification / reset / security mail paths | Present in auth + notifications |
| Safe non-enumeration on recovery | Documented intentional behavior |
| Local/mocked send | Prior phases; **no unsolicited real mail sent in Phase 9** |
| Production SPF/DKIM/DMARC | **Not attested** → G08 BLOCKED |
| Production deliverability | **Not verified** |

---

## 8. Windows Release and Signing

| Item | Status |
| --- | --- |
| Host OS | Windows 10 — packaging tooling available |
| `electron-builder.yml` | `appId: com.project.conversationaltool`; excludes `.env*`; **signing not configured** |
| Scripts | `desktop:package`, `desktop:package:installer`, `inspect`, `validate-update-metadata` |
| Update feed placeholder | `https://example.invalid/desktop-updates/` (must be replaced for real releases) |
| Authenticode certificate | **Absent / not verified** → G07 BLOCKED |
| Unsigned local build | **Not proof** of signed distribution readiness |

Phase 9 did **not** publish an installer or change update endpoints.

---

## 9. Domain, DNS, and TLS

| Prerequisite | Status |
| --- | --- |
| `PRODUCTION_PUBLIC_HOSTNAME` | Not provided → G06 BLOCKED |
| DNS ownership / records | External — not changed |
| HTTPS / cert renewal | External — not verified |
| CORS / cookie / trusted proxy for public origins | Validated by config guards when env is complete; **cannot validate without real prod env** |
| Webhook public URL | Depends on domain + TLS |

No DNS or TLS changes were made.

---

## 10. Paddle and Metering Readiness

### Paddle / M61

```text
node scripts/paddle-billing-validate.mjs --strict-approval
→ billing approval: NOT_APPROVED
→ GATE: FAIL
→ productionBillingApproved: false
→ A06 commercial matrix BLOCKED
→ unit/integration checks A01–A05, A07–A08 PASS (where applicable)
```

| Gate | Result |
| --- | --- |
| Sandbox vs live separation | Intact (sandbox config summary; live creds missing) |
| Live checkout default | Disabled / flags unset (G04 PASS) |
| Dual mandatory live flags | Required with M61; not set |
| Commercial matrix | Incomplete — `default`/`pro` still `allowAllCapabilities: true` in `entitlement-policy.ts` |
| Approval flipped? | **No** |

### Metering

| Finding | Detail |
| --- | --- |
| Semantics | Fail-open after successful AI path if durable insert + `usage.persist` enqueue both fail |
| Signal | `ai-usage-metering-gap`, `completeness: uncertain` |
| Tests | `usage-metering-service.test.ts` — 4 passed |
| Outbox / reconciliation | **Not implemented** |
| Policy change | **Not flipped** to fail-closed (owner decision) |
| Ops | Runbook section added |

**Owner decision required:** keep fail-open (availability) vs durable outbox / fail-closed (cost integrity).

---

## 11. M62 Preflight and Cutover Safety

### Phase A (`pnpm cutover:preflight` / `node scripts/m62-cutover-preflight.mjs`)

| Gate | Status |
| --- | --- |
| G01 release candidate (dirty tree) | BLOCKED |
| G02 M61 approval | BLOCKED (`NOT_APPROVED`) |
| G03 commercial matrix | BLOCKED |
| G04 live checkout env safety | PASS |
| G05 live Paddle credentials | BLOCKED |
| G06 domain/DNS/TLS | BLOCKED |
| G07 Authenticode | BLOCKED |
| G08 email + legal | BLOCKED |
| G09 backup restore (disposable) | **PASS** |
| G10 `.env.production` | BLOCKED |
| G11 compose config | PASS |
| G12 Phase B | SKIPPED (Phase A) |
| `publicCutoverStatus` | `PREPARED_BUT_BLOCKED` |
| `phaseBAllowed` | false |

### Phase B (`--phase=b`)

| Field | Value |
| --- | --- |
| G12 | BLOCKED — Phase B refused; mandatory gates unresolved; M61 approved=false |
| `phaseBExecuted` | **false** |
| Public cutover | **not performed** |

G09 improvement: preflight now reads `infrastructure/ops/readiness-results/backup-restore-drill.json` from the disposable drill. Offsite/PITR remain separate launch prerequisites (not falsely cleared).

---

## 12. Confirmed Defects and Fixes

| ID | Severity | Finding | Fix | Regression |
| --- | --- | --- | --- | --- |
| DEF-P9-01 | MEDIUM (ops gate honesty) | G09 treated disposable restore as permanently BLOCKED even after a successful local drill, with no durable evidence path | Drill test writes readiness JSON; G09 validates schema/`*_restore`/marker/`notProduction` | Re-run drill + Phase A → G09 PASS; offsite/PITR still called out |
| — | INFO | Metering fail-open ops gap under-documented for incidents | Runbook section `ai-usage-metering-gap` | N/A (docs) |

No commercial matrix rewrite, no approval flag flip, no fail-closed metering change.

---

## 13. Operational Checks and Test Results

| Command | Exit | Classification |
| --- | --- | --- |
| `git status --short` / `git rev-parse HEAD` | 0 | PASS — dirty; HEAD `c2b7874` |
| `pnpm billing:validate:strict` (via node `--strict-approval`) | non-zero gate / NOT_APPROVED | PASS execution + unresolved blockers |
| `pnpm cutover:preflight` (Phase A) | 0 (prep; BLOCKED expected) | PASS + PREPARED_BUT_BLOCKED |
| `node scripts/m62-cutover-preflight.mjs --phase=b` | 1 | PASS refusal — `phaseBExecuted: false` |
| `pnpm prod:config:check` | 9 | PASS fail-closed (missing `.env.production`) |
| `pnpm prod:compose:config` | 0 | PASS |
| DB backup-restore integration | 0 / 1 passed | PASS (disposable) |
| Privacy lifecycle integration | 0 / 8 passed | PASS (disposable) |
| Config auth + production guards | 0 / 12 passed | PASS |
| Usage metering unit | 0 / 4 passed | PASS |
| Full monorepo suite / live Paddle / real email / signed installer publish | — | SKIPPED / BLOCKED |

---

## 14. Production Launch-Blocker Register

Machine-readable companion: `phase-9-launch-blocker-register.json`.

| ID | Classification | Severity / gate | Summary |
| --- | --- | --- | --- |
| LB-P9-01 | BLOCKED_OWNER_DECISION | Launch | Approve free vs paid commercial matrix; `default`/`pro` both `allowAllCapabilities: true` |
| LB-P9-02 | BLOCKED_EXTERNAL_PREREQUISITE | Launch | M61 `productionBillingApproved` false; live Paddle evidence incomplete |
| LB-P9-03 | BLOCKED_EXTERNAL_PREREQUISITE | Launch | Live `PADDLE_LIVE_*` credentials not in this environment |
| LB-P9-04 | BLOCKED_EXTERNAL_PREREQUISITE | Launch | Domain / DNS / TLS (`PRODUCTION_PUBLIC_HOSTNAME`) |
| LB-P9-05 | BLOCKED_EXTERNAL_PREREQUISITE | Launch | Windows Authenticode + signed installer verification |
| LB-P9-06 | BLOCKED_EXTERNAL_PREREQUISITE | Launch | Email SPF/DKIM/DMARC + deliverability attestation |
| LB-P9-07 | BLOCKED_OWNER_DECISION | Launch | Formal privacy policy / Terms legal review |
| LB-P9-08 | BLOCKED_EXTERNAL_PREREQUISITE | Launch | Operator `.env.production` + secret injection |
| LB-P9-09 | BLOCKED_EXTERNAL_PREREQUISITE | Launch | Offsite backups, encryption, PITR, retention alerts |
| LB-P9-10 | BLOCKED_OWNER_DECISION | Ops risk | Metering fail-open vs outbox/fail-closed policy |
| LB-P9-11 | BLOCKED_EXTERNAL_PREREQUISITE | Ops | Production alert destinations / on-call routing |
| LB-P9-12 | IMPLEMENTED_NOT_OPERATIONALLY_VERIFIED | Ops | Health/logging locally proven; prod telemetry unproven |
| LB-P9-13 | VERIFIED_READY | Gate tooling | Disposable logical restore drill + G09 evidence path |
| LB-P9-14 | VERIFIED_READY | Gate tooling | M62 Phase B refuses while blockers remain |
| LB-P9-15 | VERIFIED_READY | Gate tooling | Live checkout flags safe while M61 false |
| LB-P9-16 | REQUIRES_RETEST | Pre-launch | Clean RC commit + full preflight after owner approvals |
| LB-P9-17 | BLOCKED_EXTERNAL_PREREQUISITE | Product | Live AI / physical audio-screen (Phases 7–8 carry-forward) |

---

## 15. Remaining External and Owner Prerequisites

**Owner / counsel**

1. Commercial free/pro entitlement and price matrix (replace `allowAllCapabilities: true` equivalence).  
2. Formal privacy policy and Terms approval (AI drafts are not legal sign-off).  
3. Metering completeness policy (fail-open vs durable recovery).  
4. Candidate RPO/RTO if contractual DR is required.  

**Operator / infrastructure**

1. Provision untracked `.env.production` via approved secret injection; re-run `prod:config:check`.  
2. Domain ownership, DNS, TLS, reverse-proxy trusted headers.  
3. Live Paddle credentials + live validation only after commercial approval.  
4. Authenticode certificate + signed installer smoke.  
5. Email domain authentication + deliverability proof.  
6. Offsite backup storage, encryption, PITR, backup-failure alerts.  
7. Production monitoring/alert destinations.  

**Explicitly not done in Phase 9**

- Public cutover (M62 Phase B execution)  
- Live checkout enablement  
- DNS/TLS mutation  
- Installer publication  
- Real customer email blast  
- Git commit  

---

## 16. QA Artifact Path

- `docs/development/adversarial-qa/phase-9-production-privacy-operations.md`  
- `docs/development/adversarial-qa/phase-9-launch-blocker-register.json`  
- Readiness (gitignored / local): `infrastructure/ops/readiness-results/backup-restore-drill.json`, `m62-cutover-preflight.json`, `paddle-billing-validation.json`  

Prior: `phase-1` … `phase-8-*` preserved.

---

## 17. Git Status — No Commit, No Deployment

HEAD remains `c2b7874e85dd9e6c87fbabb3924552014a58a0af` on `main`.  
Working tree remains dirty.  
**No commit, push, production deploy, DNS change, live Paddle charge, installer publish, or cutover.**

### Acceptance checklist

- [x] Dirty tree + Phases 1–8 preserved  
- [x] Production config/validation paths inspected  
- [x] Secret / artifact exposure assessed (no secret values printed)  
- [x] Security gates / production guards regression-tested where local  
- [x] Health/observability/incident docs assessed; alerting gap documented  
- [x] Disposable backup/restore drill executed; prod DR gaps explicit  
- [x] Privacy export/deletion assessed against implementation  
- [x] Legal approval not fabricated  
- [x] Email readiness assessed without unintended real send  
- [x] Windows release/signing evaluated; Authenticode BLOCKED  
- [x] Domain/TLS prerequisites documented  
- [x] Paddle live-checkout / approval gates unchanged and enforced  
- [x] Metering fail-open evaluated + runbooked  
- [x] M62 preflight + Phase B refusal tested safely  
- [x] Launch-blocker register written  
- [x] DEF-P9-01 fixed with evidence path  
- [x] Commands + exit classifications recorded  
- [x] External items remain BLOCKED where evidence absent  
- [x] No production action / no commit  

**ORVAYA is not production-launch-ready.** Local validators and disposable drills pass where expected; mandatory external and owner gates remain blocked.
