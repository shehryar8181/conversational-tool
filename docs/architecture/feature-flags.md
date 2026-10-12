# Feature flags (M39)

Centralized, server-controlled operational feature flags. Flags control release and kill-switch availability. They do **not** grant entitlements, bypass quotas, or replace authentication/authorization.

## Evaluation order (AI provider paths)

1. Authenticate and establish trusted `userId`
2. Validate request / ownership
3. Evaluate operational feature flag (`FeatureFlagService.requireEnabled`)
4. M38 entitlement + quota admission / reservation
5. Submit provider operation
6. M37 metering + M38 reservation finalization

A flag set to `true` only allows the request to continue to M38 and later gates.

## Registry defaults

| Flag key | Default | Notes |
| --- | --- | --- |
| `screen_vision` | enabled | Screen vision / coding / debugging analysis |
| `language_barrier` | enabled | Translation and suggested replies |
| `resume_ai_analysis` | enabled | AI resume extraction after explicit consent |

Unknown flags never evaluate as enabled.

## Configuration source of truth

- **Definitions / defaults:** `@project/feature-flags` registry (code)
- **Operator overrides:** `FEATURE_FLAGS_OVERRIDES` env JSON, validated at API startup via `@project/config`
- **Reload:** process restart (same model as other env config)
- Removing an override restores the registry default

Example:

```json
{
  "screen_vision": { "enabled": false },
  "language_barrier": { "percentage": 25 },
  "resume_ai_analysis": { "enabledAccountIds": ["trusted-user-id"] }
}
```

Precedence inside a flag: global `enabled: false` (kill) → account targeting → percentage rollout → global `enabled: true` → registry default.

## Rollout

Deterministic SHA-256 bucket over `flagKey\\0accountId` → `0..99`. Percentage `N` includes buckets `[0, N)`. Requires trusted server-side `userId`. Clients cannot supply account IDs to force cohort membership.

## API

- `GET /api/v1/me/features` — authenticated, client-visible effective booleans only
- Disabled feature → `FEATURE_DISABLED` (403)

## Out of scope

Admin flag editor (M42), experiment analytics (M52), prompt/model management (M40–M41), entitlements/quotas (M38).
