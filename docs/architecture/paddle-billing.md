# Paddle Billing (M59–M60)

Paddle Billing is the sole payment provider for Interview AI Assistant.

| Milestone | Scope |
| --- | --- |
| **M59** | Sandbox checkout, signed webhooks, checkout attempt correlation |
| **M60** | Subscription lifecycle, entitlement sync, customer portal |
| **M61** | Production billing validation |
| **M62** | Live cutover |

## Configuration

| Variable | Notes |
| --- | --- |
| `PADDLE_ENVIRONMENT` | Must be `sandbox` until M61 |
| `PADDLE_API_KEY` | Server-only |
| `PADDLE_WEBHOOK_SECRET` | Notification-destination secret |
| `PADDLE_CLIENT_TOKEN` | Returned to authenticated clients for Paddle.js |
| `PADDLE_PRICE_ID_PRO` | Maps internal plan `pro` → sandbox Price ID |

Missing configuration keeps checkout unavailable without blocking the API.

## Data model

| Table | Role |
| --- | --- |
| `paddle_checkout_attempts` | Local checkout ↔ Paddle transaction |
| `paddle_webhook_events` | Durable event dedupe (`paddle_event_id` unique) |
| `paddle_subscriptions` | Authoritative local subscription view |

Subscription fields include provider status, plan id, customer id, period/next billing dates, scheduled-change action/effective time, and last applied event occurrence time (ordering guard).

## Access policy (M60)

| Provider status | Paid Pro entitlement |
| --- | --- |
| `active` | Granted (`policyKey=pro`, `source=paddle`) |
| `trialing` | Granted while provider status is trialing |
| `past_due` | **Preserved** during Paddle recovery (no invented grace period) |
| `paused` | Revoked (paddle-sourced assignment → `default`) |
| `canceled` | Revoked when status is actually canceled |
| Scheduled cancel while still `active` | **Access kept** until cancellation becomes effective |

Unknown / unmapped Price IDs never grant new paid access.

**Capability note:** Builtin policies `default` and `pro` currently share the unrestricted capability set from M38. Subscription sync still assigns the correct `policyKey` so future paid-only splits can be configured without changing the webhook pipeline.

**Protected sources:** Assignments with `source` `admin` or `manual` are not overwritten by Paddle revoke/grant.

**Multi-subscription:** Effective paid access is granted if **any** linked subscription status grants access.

## Webhooks

- Route: `POST /api/v1/billing/webhooks/paddle` (raw body + SDK signature verify, 5s timestamp tolerance)
- Supported: `transaction.completed`, `subscription.created|activated|updated|trialing|past_due|paused|resumed|canceled`
- Unsupported signed events → stored as `ignored`
- Unmatched subscription events → `pending` + non-2xx so Paddle retries
- Stale events (older `occurred_at` than stored) do not regress status

## Customer APIs

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/billing/checkout/config` | Checkout availability |
| POST | `/api/v1/billing/checkout/transactions` | Server-created transaction |
| GET | `/api/v1/billing/checkout/attempts/:id` | Owner-only attempt status |
| GET | `/api/v1/billing/subscription` | Verified billing state |
| POST | `/api/v1/billing/portal-session` | Fresh Paddle customer portal URL |

Portal URLs are generated on demand and must not be logged or cached.

## UI

`/app/account/billing` shows subscription status, scheduled cancellation notices, past-due attention, checkout, and portal handoff. Browser overlay callbacks are never treated as payment authority.

## Testing

```bash
pnpm --filter @project/billing test
pnpm --filter @project/api exec vitest run test/integration/paddle-billing.integration.test.ts
pnpm --filter @project/api exec vitest run test/integration/paddle-subscription-lifecycle.integration.test.ts
pnpm --filter @project/web test:e2e -- billing-checkout.spec.ts
```

Default CI uses deterministic fixtures only. Live sandbox smoke requires explicit operator credentials and is not part of ordinary CI.

## Operator diagnostics

- Inspect `paddle_webhook_events.processing_status` (`processed` / `pending` / `ignored` / `failed`)
- Correlate via `paddle_transaction_id` / checkout attempt / subscription id
- Do not paste raw webhook payloads or portal URLs into tickets

## Privacy (M50)

Checkout attempts and subscriptions export as metadata-only; webhook event rows are excluded. Account purge deletes all three paddle tables for the user.
