# M62 final production cutover checklist

Two-phase cutover. **Phase B is forbidden** while M61 reports `productionBillingApproved: false`.

Related: [paddle-production-billing.md](./paddle-production-billing.md), [launch-readiness.md](../development/launch-readiness.md), [incident-runbook.md](./incident-runbook.md).

## Commands

```bash
# Phase A — preparation / blocker report (default)
pnpm cutover:preflight
# Artifact: infrastructure/ops/readiness-results/m62-cutover-preflight.json

# Evaluate Phase B readiness (still does not mutate DNS/TLS/checkout)
pnpm cutover:preflight -- --phase=b

# M61 billing evidence (never rewrite the approval field by hand)
pnpm billing:validate
pnpm billing:validate:strict
```

Statuses: `PASS` / `FAIL` / `BLOCKED` / `SKIPPED` / `NOT_APPLICABLE`. Missing evidence is never `PASS`.

## Phase A — preparation (permitted while billing is NOT_APPROVED)

- [ ] Clean identifiable RC (`pnpm release:candidate`)
- [ ] Run `pnpm cutover:preflight` and review blockers
- [ ] Confirm M61 artifact `productionBillingApproved` (do **not** edit the JSON)
- [ ] Keep `PADDLE_ALLOW_LIVE_CHECKOUT` and `PADDLE_PRODUCTION_BILLING_APPROVED` unset
- [ ] Keep sandbox checkout tests operational
- [ ] Validate Compose render (`pnpm prod:compose:config`)
- [ ] Document operator actions for every BLOCKED gate

## Mandatory Phase B gates (all required)

| ID | Requirement | Evidence |
| --- | --- | --- |
| G02 | M61 `productionBillingApproved=true` | `paddle-billing-validation.json` from `pnpm billing:validate` |
| G03 | Approved commercial free/paid matrix + distinct entitlements | `commercial-plan-matrix.json` + M38 policies |
| G04 | Live checkout flags only after approval | Both env flags; never alone |
| G05 | Live Paddle credentials + catalog/webhook verification | `PADDLE_LIVE_*` + `--live-readonly` |
| G06 | Approved hostname / DNS / TLS | Operator DNS + certificate |
| G07 | Windows package + Authenticode | Signed installer smoke |
| G08 | Email deliverability + formal privacy/ToS | Operator + counsel |
| G09 | Backup + disposable restore drill | `prod:backup` / isolated restore |
| G10 | Real `.env.production` | Operator secrets (never commit) |
| G11 | Production Compose renders | `pnpm prod:compose:config` |
| G12 | Explicit cutover authorization | `M62_CUTOVER_AUTHORIZED=1` + human approval |

If any mandatory gate is FAIL/BLOCKED/unverifiable → **do not** enable live checkout or public routing.

## Live checkout activation (after gates clear)

Live checkout requires **all** of:

1. Authoritative M61 `productionBillingApproved=true`
2. Approved commercial matrix on disk (server also re-checks at transaction creation)
3. Valid live Paddle secrets/catalog/webhook destination
4. Trusted production HTTPS URLs
5. `PADDLE_ALLOW_LIVE_CHECKOUT=1`
6. `PADDLE_PRODUCTION_BILLING_APPROVED=1` (attestation matching M61 — never set while M61 is false)
7. Explicit operator cutover authorization

`PADDLE_ALLOW_LIVE_CHECKOUT=1` alone **must not** enable payments.

## Phase B — public cutover sequence (operator-executed)

Only after `pnpm cutover:preflight -- --phase=b` reports `phaseBAllowed=true` and leadership authorizes:

1. Freeze merges; tag the RC commit.
2. Take Postgres backup; store off-host; restore-drill on disposable `*_restore` if not already done.
3. Apply migrations once (`pnpm prod:migrate`) against the verified production target.
4. Roll API + worker, then web + admin.
5. Verify `/health/ready`, marketing home, login, admin access-denied.
6. Activate edge TLS / DNS only after health verification.
7. Enable live checkout flags in the secure runtime store; restart API.
8. Controlled smoke: checkout config unavailable→available, signed webhook, subscription entitlement (synthetic tester).
9. Publish **signed** desktop artifacts to the update feed.
10. Optional remote alert webhook.
11. Monitor errors; keep rollback images ready.

This repository’s preflight **does not** mutate DNS, TLS, or provider accounts.

## Rollback / containment

- Disable live checkout immediately: unset `PADDLE_ALLOW_LIVE_CHECKOUT` and `PADDLE_PRODUCTION_BILLING_APPROVED`, redeploy API.
- Prefer image rollback before schema changes; schema rollback is not automatic.
- Restore only into isolated targets first (`--confirm RESTORE`).
- Do not auto-cancel subscriptions or invent refunds.
- Rotate compromised Paddle/AI keys via provider dashboard + secure secret store.
- Preserve webhook event rows for diagnosis; do not paste raw payloads.

## Explicitly out of automated scope

- Inventing prices or free/paid capability splits
- Rewriting M61 approval artifacts
- Public DNS/TLS without operator control
- Publishing unsigned desktop installers
- Silent sandbox↔live credential fallback
