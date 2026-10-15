# Usage quotas and entitlements (M38)

Server-side capability entitlement and quota admission on top of M37 metering.

## Default policy

Policy key `default`:

- Allows all current AI capabilities.
- Configures **no numeric quotas** (all dimensions unmetered).
- Existing accounts without an assignment resolve to `default`.

Restrictive policies (for example `test_restricted`) exist for automated tests only and are not product plans.

Paid plan key `pro` is assigned by M60 Paddle subscription sync (`source=paddle`). Until a commercial free/paid capability split is approved, `pro` mirrors the unrestricted capability set of `default`; the assignment still tracks verified subscription state.

## Admission flow

```text
Trusted HTTP / WS boundary
  → resolve authenticated userId
  → QuotaAdmissionService.admit (advisory lock + reservation when quotas apply)
  → createEntitledTextModelProvider / transcription session open
  → provider attempt
  → M37 UsageMeteringService.record
  → finalize reservation from usage event
```

## Enforced dimensions

| Metric | Reservation strategy |
| --- | --- |
| `request_attempts` | Reserve 1 unit per actual provider attempt / transcription session |
| `output_tokens` | Reserve `maxOutputTokens` before submission; finalize with provider-reported output when available |

Strict `input_tokens` / `total_tokens` quotas are **not** supported until a defensible input tokenizer/estimator exists. Policies that need those metrics must not be configured as strict limits in M38.

Missing provider usage is never treated as zero: finalized token fields stay null and output sums fall back to the reserved budget.

## API

- `GET /api/v1/me/entitlements` — read-only effective policy summary for the signed-in account.
- Errors: `ENTITLEMENT_DENIED` (403), `QUOTA_EXCEEDED` (429) with safe `details` (metric, limit, used, resetAt when known).

## Out of scope

Feature flags (M39), admin entitlement UI (M42), analytics dashboards (M43), monetary quotas. Subscription sync is M60 (see [paddle-billing.md](./paddle-billing.md)); production billing validation is M61.
