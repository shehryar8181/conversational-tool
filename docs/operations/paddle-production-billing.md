# Paddle production billing runbook (M61)

Evidence-based production billing validation for Interview AI Assistant. This document does **not** authorize public cutover (M62).

Related: [paddle-billing.md](../architecture/paddle-billing.md), [launch-readiness.md](../development/launch-readiness.md), [m62-cutover-checklist.md](./m62-cutover-checklist.md).

## Validation levels

| Level | Command / flag | Network | Financial |
| --- | --- | --- | --- |
| A — Local deterministic | `pnpm billing:validate` | No | No |
| B — Sandbox | `pnpm billing:validate -- --sandbox` | Sandbox API | No (read-only probes) |
| C — Live read-only | `pnpm billing:validate -- --live-readonly` | Live API via `PADDLE_LIVE_*` | No |
| D — Live transaction smoke | `--live-transaction` + `PADDLE_LIVE_TRANSACTION_AUTHORIZED=1` | Live | Yes — **manual only** |

Statuses: `PASS` / `FAIL` / `BLOCKED` / `SKIPPED` / `NOT_APPLICABLE`.

Artifact: `infrastructure/ops/readiness-results/paddle-billing-validation.json` (gitignored).

`BLOCKED` and `SKIPPED` are never treated as `PASS`. Use `--strict-approval` when requiring commercial + live evidence before claiming billing approval.

## Environment separation

| Secret | Sandbox (app / Level B) | Live validation (Level C) |
| --- | --- | --- |
| API key | `PADDLE_API_KEY` | `PADDLE_LIVE_API_KEY` |
| Webhook secret | `PADDLE_WEBHOOK_SECRET` | `PADDLE_LIVE_WEBHOOK_SECRET` |
| Client token | `PADDLE_CLIENT_TOKEN` | `PADDLE_LIVE_CLIENT_TOKEN` |
| Pro Price ID | `PADDLE_PRICE_ID_PRO` | `PADDLE_LIVE_PRICE_ID_PRO` |
| Environment | `PADDLE_ENVIRONMENT=sandbox` | Live probes always use production API |

Rules:

- Never fall back from live to sandbox (or the reverse).
- Never print secret values in logs, tickets, or readiness JSON.
- `PADDLE_ENVIRONMENT=production` may load live runtime secrets for readiness, but **live checkout stays disabled** until M61 approval is true and M62 sets **both** `PADDLE_ALLOW_LIVE_CHECKOUT=1` and `PADDLE_PRODUCTION_BILLING_APPROVED=1`.
- Credential prefix mismatches (for example sandbox env + `pdl_live_` key) disable checkout.

## Commercial plan / entitlement matrix

Paid production value is **not** approved while builtin `default` and `pro` policies share unrestricted capabilities.

1. Copy `infrastructure/ops/billing/commercial-plan-matrix.example.json` to `commercial-plan-matrix.json` (or set `PADDLE_COMMERCIAL_MATRIX_PATH`).
2. Fill live Price IDs, currency, interval, and approved customer copy from the real Paddle catalog and product decision.
3. Implement the corresponding free/paid distinction in M38 entitlement policies.
4. Set `approved=true` with `approvedAt` / `approvedBy` only after product-owner attestation.

Do not invent prices, trials, quotas, or capability lists to clear the blocker.

## Operator procedures

### Verify live catalog (read-only)

```bash
# Supply PADDLE_LIVE_* through the secure runtime env — never paste into chat/git
pnpm billing:validate -- --live-readonly
```

Confirm `C02_live_price` reports the expected currency/interval without dumping provider payloads.

### Verify notification destinations

Level C lists destination **counts** only. In the Paddle live dashboard, confirm:

- Destination URL matches the approved HTTPS API webhook path
- Required transaction + subscription events are selected
- Live signing secret differs from sandbox
- Secret is injected as `PADDLE_WEBHOOK_SECRET` (runtime) / documented separately for live

### Diagnose webhook events

- Query `paddle_webhook_events.processing_status` (`processed` / `pending` / `ignored` / `failed`)
- Correlate via transaction / subscription / checkout attempt IDs
- Do not paste raw payloads, signatures, or portal URLs into tickets

### Reconcile local vs provider state

Prefer read-only provider GETs for the known subscription ID. Never invent a local grant from an unexplained mismatch. Use M60 pending/retry semantics for unmatched events.

### Disable checkout safely

1. Clear or remove Price IDs / API key from the runtime env, **or**
2. Ensure `PADDLE_ALLOW_LIVE_CHECKOUT` and `PADDLE_PRODUCTION_BILLING_APPROVED` are unset, **or**
3. Set `PADDLE_ENVIRONMENT` / credentials so `checkoutEnabled=false`
4. Redeploy API; confirm `GET /api/v1/billing/checkout/config` returns unavailable
5. Preserve webhook processing if investigating paid subscribers

### Controlled live smoke (manual)

Requires explicit dual authorization (`PADDLE_BILLING_VALIDATE_LIVE_TRANSACTION=1` and `PADDLE_LIVE_TRANSACTION_AUTHORIZED=1`). The runner **does not** create charges automatically. If product leadership authorizes a smoke:

1. Use a designated internal tester account and an approved low-risk live price.
2. Record transaction ID + environment (no card data).
3. Confirm webhook → local subscription → entitlement policy assignment.
4. Cancel via Paddle customer portal / dashboard per Paddle rules.
5. Do not promise immediate refunds.

### Key rotation

Rotate in the Paddle dashboard, inject new values through the secure runtime store, restart API/worker, re-run Level C probes, and revoke the old key.

## M61 approval decision

Production billing is approved only when:

- Deterministic Level A checks pass
- Commercial matrix is approved **and** free/paid entitlements differ
- Live read-only auth + catalog (+ notification destinations where required) pass with real evidence

Otherwise the runner reports `NOT_APPROVED`. Sandbox success alone is insufficient.

## Deferred to M62

- Public domain / DNS / TLS cutover
- Authenticode signing
- Public live checkout activation (both M62 flags after M61 approval)
- `pnpm cutover:preflight` Phase B / public DNS-TLS mutation
- Optional remote alert webhook
- Public launch
