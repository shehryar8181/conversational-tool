# Paddle Billing (M59)

Paddle Billing is the sole payment provider for Interview AI Assistant. M59 implements **sandbox** checkout and verified webhook persistence only.

## Scope

| In M59 | Deferred |
| --- | --- |
| Official `@paddle/paddle-node-sdk` server client | Subscription lifecycle (M60) |
| Server-created checkout transactions | Entitlement / quota enforcement from payments (M60) |
| Account portal overlay checkout (Paddle.js) | Production billing validation (M61) |
| Signed webhook verification + durable event dedupe | Live Paddle mode / cutover (M62) |
| Local checkout attempt correlation | Invoice history, refunds, plan changes |

## Configuration

All secrets are loaded through `@project/config` (`loadPaddleBillingConfig`). Empty configuration keeps checkout **unavailable** without blocking API boot.

| Variable | Where | Notes |
| --- | --- | --- |
| `PADDLE_ENVIRONMENT` | api | Must be `sandbox` (M59). Other values disable checkout. |
| `PADDLE_API_KEY` | api (server-only) | Sandbox API key |
| `PADDLE_WEBHOOK_SECRET` | api (server-only) | Notification destination secret |
| `PADDLE_CLIENT_TOKEN` | api → returned to authenticated clients | Public Paddle.js token |
| `PADDLE_PRICE_ID_PRO` | api | Maps internal plan `pro` → sandbox Price ID |

Never embed API keys or webhook secrets in Next.js, Electron, or Docker build args.

## Checkout flow

1. Authenticated `GET /api/v1/billing/checkout/config` returns availability, sandbox client token, and allowlisted plans.
2. Authenticated `POST /api/v1/billing/checkout/transactions` with `{ planId }` creates a local attempt, then a Paddle transaction with `collectionMode: 'automatic'` and `customData.checkoutAttemptId`.
3. Client opens `Paddle.Checkout.open({ transactionId })` after `Paddle.Environment.set('sandbox')` + `Initialize`.
4. Browser callbacks are **not** payment authority. Clients poll `GET /api/v1/billing/checkout/attempts/:id` (owner-only).

Paddle does not support client-supplied idempotency keys. Ambiguous create timeouts are stored as `provider_uncertain` and are not blindly retried.

## Webhooks

- Route: `POST /api/v1/billing/webhooks/paddle`
- Header: `Paddle-Signature`
- Raw JSON body preserved for SDK `isSignatureValid` (5s timestamp tolerance in SDK 3.10.0)
- Supported event: `transaction.completed` (marks attempt `completed`)
- Other signed events: recorded as `ignored` (no entitlement changes)
- Duplicate `event_id`: acknowledged without re-applying effects

## Schema

- `paddle_checkout_attempts` — ownership, plan id, provider transaction id, status
- `paddle_webhook_events` — unique provider event id + processing outcome

No raw provider payloads or card data are stored. M50 purge deletes both tables for the account.

## Testing

Deterministic coverage (no real Paddle network):

```bash
pnpm --filter @project/billing test
pnpm --filter @project/config test
pnpm --filter @project/api test:integration -- paddle-billing
```

Optional live sandbox smoke requires operator-supplied sandbox credentials and is **not** part of default CI.

## Operator setup

1. Create a Paddle sandbox seller account and catalog Price for Pro.
2. Create a sandbox API key, client-side token, and notification destination pointing at your API `/api/v1/billing/webhooks/paddle`.
3. Set the env vars above (never commit values).
4. Confirm checkout shows as available in `/app/account/billing`.

Seller onboarding approval, payout eligibility, and live payments are **not** claimed by M59.
