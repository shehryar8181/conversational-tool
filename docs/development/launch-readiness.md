# Launch readiness (M58)

Evidence-based readiness assessment for Interview AI Assistant / Conversational Tool. This milestone prepares for **M59+ billing and M62 cutover**; it does **not** approve a public paid launch.

Related: [production-infrastructure.md](../architecture/production-infrastructure.md), [end-to-end-qa.md](./end-to-end-qa.md), [integration-testing.md](./integration-testing.md), [incident-runbook.md](../operations/incident-runbook.md), [m62-cutover-checklist.md](../operations/m62-cutover-checklist.md).

## Release candidate identity

```bash
pnpm release:candidate
# writes infrastructure/ops/readiness-results/release-candidate.json (gitignored)
```

Identity fields:

| Field | Source |
| --- | --- |
| `productVersion` | `apps/desktop/package.json` `version` (installer / Electron metadata) |
| `git.commit` | `git rev-parse HEAD` (never fabricated) |
| `git.dirty` | `git status --porcelain` |
| Component versions | `apps/*/package.json` |

A dirty working tree fails the default pre-release gate unless `PRE_RELEASE_ALLOW_DIRTY=1`.

## Pre-release validation gate

```bash
pnpm release:validate:quick    # lint, typecheck, unit+integration, compose, prod config fixture
pnpm release:validate:full     # quick + web/admin E2E + build + prod audit (informational)
pnpm release:validate:desktop  # Electron E2E (Windows)
```

Each step reports `PASS` / `FAIL` / `BLOCKED` / `SKIPPED` separately. The process exits nonzero if any **required** step is `FAIL` or `BLOCKED`. Results: `infrastructure/ops/readiness-results/pre-release-<mode>.json`.

Do not treat a green build alone as launch approval.

## Status meanings

| Status | Meaning |
| --- | --- |
| PASS | Verified with sufficient evidence in this assessment |
| FAIL | Checked and did not meet the requirement |
| BLOCKED | Could not verify (missing tool, credential, OS, or hardware) |
| DEFERRED | Intentionally assigned to a later roadmap milestone |
| NOT APPLICABLE | Does not apply to the inspected implementation |

`BLOCKED`, `DEFERRED`, and `NOT APPLICABLE` are **not** PASS.

## Readiness register

Statuses below reflect the M58 assessment against commit evidence produced by the validation gate and repository inspection. Re-run `pnpm release:validate:*` and update the “Evidence / result” column when reassessing.

| ID | Requirement | Class | Evidence / command | Status | Notes / next action |
| --- | --- | --- | --- | --- | --- |
| LR-01 | Clean identifiable RC (commit + versions) | required gate | `pnpm release:candidate` | PASS* | *At assessment time; re-verify before promoting |
| LR-02 | Lint + typecheck clean | required gate | `pnpm lint` / `pnpm typecheck` | PASS* | Via pre-release quick/full |
| LR-03 | Unit + M56 integration tests | required gate | `pnpm test` | PASS* | Needs local/CI Postgres+Redis |
| LR-04 | M57 web + admin E2E | required gate | `pnpm test:e2e` | PASS* | Chromium; isolated `*_test` DB |
| LR-05 | M57 desktop E2E | controlled limitation | `pnpm test:e2e:desktop` | PASS* / BLOCKED off Windows | Not in default Ubuntu CI |
| LR-06 | Workspace production build | required gate | `pnpm build` | PASS* | Windows standalone builds use `scripts/run-next-build.mjs` (junction fallback when symlink EPERM) |
| LR-07 | Production Compose renders | required gate | `pnpm prod:compose:config` | PASS* | |
| LR-08 | Production env guards (fixture) | required gate | `validate-production-config.mjs` + fixture | PASS* | Real `.env.production` is operator-owned |
| LR-09 | Operator `.env.production` filled | deferred roadmap | Operator | DEFERRED | Before M62 rehearsal with real secrets |
| LR-10 | Auth / session / account isolation (web) | required gate | M57 account-portal + auth-session | PASS | |
| LR-11 | Admin authorization boundary | required gate | M57 admin-access | PASS | |
| LR-12 | Privacy controls + analytics default-off | required gate | M57 preferences-privacy + M50/M52 code | PASS | Formal legal policy review is human |
| LR-13 | AI orchestration with deterministic providers | required gate | M56 AI/realtime integration + `E2E_FAKE_ASSISTANCE` | PASS | Live provider smoke DEFERRED/operator |
| LR-14 | Fully automated answer-generation E2E (no mic) | controlled limitation | Product has no safe text-only Q→A UI | NOT APPLICABLE as product gap invent | Covered by M56 fakes + desktop shell E2E; live mic = operator smoke |
| LR-15 | Live microphone / OS screen picker | controlled limitation | Hardware | BLOCKED in CI | Manual Windows smoke before public launch |
| LR-16 | Password-reset request UI + safe responses | required gate | M57 `auth-session` forgot-password journey + unit tests | PASS | Full inbox link E2E incomplete → see LR-17 |
| LR-17 | Password-reset inbox link E2E | controlled limitation | Needs memory transport + link oracle | BLOCKED | Operator: enable test transport; not a feature absence |
| LR-18 | Production email deliverability (SPF/DKIM) | deferred roadmap | Operator mail | DEFERRED | M62 ops |
| LR-19 | Usage metering / quotas / feature flags | required gate | M56 + package tests | PASS | Billing enforcement M60 |
| LR-20 | Backup script exists + isolated restore contract | required gate | `prod:backup` / `prod:restore` docs + code | PASS | Live restore drill on disposable DB is operator |
| LR-21 | Isolated backup/restore drill executed this run | controlled limitation | Operator + disposable `*_restore` | BLOCKED unless run | Do not restore over shared/dev DB |
| LR-22 | Observability health live/ready | required gate | `/health/live`, `/health/ready` + M51 | PASS | Remote alert webhook M62 |
| LR-23 | Incident runbook published | required gate | [incident-runbook.md](../operations/incident-runbook.md) | PASS | |
| LR-24 | Desktop unpackaged authenticity / signing | deferred roadmap | Authenticode | DEFERRED | M62 |
| LR-25 | Desktop package generate + inspect | controlled limitation | `desktop:package` + `desktop:package:inspect` | BLOCKED unless run on Windows | Unsigned ≠ release-ready |
| LR-26 | Paddle Billing / subscriptions | deferred roadmap | M59–M61 | BLOCKED* | *M59/M60 implemented; M61 runner exists (`pnpm billing:validate`). Production billing **NOT_APPROVED** until commercial free/paid matrix + live evidence |
| LR-27 | Public DNS / TLS / cutover | deferred roadmap | M62 checklist | BLOCKED* | *`pnpm cutover:preflight` Phase A preparation only while G02–G12 unresolved; no public cutover executed |
| LR-28 | Production dependency audit (shipped paths) | required gate | `pnpm audit --prod` + remediation | PASS* | Nodemailer upgraded in M58; remaining findings triaged in risk register |
| LR-29 | Formal privacy policy / ToS legal approval | human review | Trust page discloses absence | BLOCKED | Product owner / counsel before public launch |
| LR-30 | Misleading public pricing/payment claims | required gate | `product-claims.ts` + trust page | PASS | Explicitly no published pricing |

\* Reconfirm with the gate on the exact RC commit before promotion.

## M57 coverage classification

| Gap | Classification |
| --- | --- |
| No text-only answer-generation E2E | Controlled limitation / NOT APPLICABLE to invent UI — core path is listen→detect→answer; M56 covers orchestration |
| Live OpenAI in E2E | Controlled limitation — deterministic suite must not require paid credits; optional operator smoke |
| Mic / screen picker | Controlled limitation — Windows manual smoke |
| Password-reset email link | Controlled limitation — feature exists; inbox oracle missing |
| Packed installer / Authenticode | DEFERRED M62 |
| Paddle Billing | M59/M60 code complete; M61 validation runner; commercial matrix + live evidence BLOCKED; M62 cutover deferred |
| Desktop E2E not in Ubuntu CI | Controlled limitation — Windows gate available |

## Go / no-go (M58 scope)

**Decision: READY WITH CONDITIONS** to proceed to **M59 (Paddle Billing checkout)**.

Public **paid** launch remains **not approved** until M59–M61 and M62 cutover gates pass.

### Conditions

1. Re-run `pnpm release:validate:full` on a clean tree at the promotion commit.
2. On Windows before public desktop distribution: `pnpm release:validate:desktop` and (optional) package inspect; signing remains M62.
3. Operator-owned: production `.env.production`, email deliverability, optional backup restore drill, legal privacy/ToS review (LR-29).
4. Live AI provider smoke is operator-defined; do not treat fake-provider PASS as live-provider PASS.
5. Complete M59–M61 billing before claiming a paid SaaS launch.

## Risk register (M58)

| Risk ID | Description | Component | Evidence | Severity rationale | Status | Mitigation / next |
| --- | --- | --- | --- | --- | --- | --- |
| RK-01 | Nodemailer advisories on SMTP path | `@project/notifications` | `pnpm audit --prod` | High — production email transport | Mitigated | Upgraded to `nodemailer@^10.0.9` in M58 |
| RK-02 | Tinypool / PostCSS / Vitest advisories in audit | Dev toolchain | `pnpm why tinypool` → vitest only | Critical labels but **dev-only** path | Accepted for M58 | Monitor; not shipped in API runtime containers |
| RK-03 | `sprintf-js` via `mammoth` (resume import) | API resume path | audit; no patched version listed | Moderate | Accepted with monitoring | Vendor update when available; input already size-bounded |
| RK-04 | Answer generation not covered by browser E2E without mic | Desktop AI | M57 docs | Medium — core value path | Accepted as controlled limitation | Rely on M56 + Windows manual smoke before launch |
| RK-05 | No formal privacy/ToS document | Marketing trust page | Trust page copy | High for public launch | Open | Human legal review (LR-29); not invent policy text in M58 |
| RK-06 | Remote backups / alert webhooks unconfigured | Ops | M55 docs | Medium | Deferred M62 | Operator config |
| RK-07 | Unsigned Windows installers | Desktop | electron-builder.yml | High for public distribution | Deferred M62 | Authenticode |
| RK-08 | Billing absent while product usable | Product | roadmap | Expected | Deferred M59–M61 | Do not claim paid plans |

## Human approvals still required

- Legal privacy policy / terms (LR-29).
- Production secrets ownership and rotation procedure sign-off.
- Optional live AI and Windows hardware smoke results attached to the RC record.
- Billing and cutover approvals after M59–M62.
