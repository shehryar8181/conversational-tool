# AI usage metering (M37)

Trusted measurement of AI provider consumption. Does **not** enforce quotas (M38), bill customers (M59–M61), or build admin analytics dashboards (M43).

## Canonical path

```text
Trusted route / realtime handler
  → runWithAiUsageAttribution({ userId, feature, … })
  → createMeteredTextModelProvider(innerProvider)
  → generate / generateStream (one attempt → one event)
  → UsageMeteringService.record (idempotent by attemptId)
  → ai_usage_events
```

Metering failures are logged without prompts/content and never convert a successful AI response into a user-visible generation failure.

## Features instrumented

| Feature | Path |
| --- | --- |
| `question_detection` / `answer_generation` | Realtime assistance (shared metered provider; inferred from `:detect` / `:answer`) |
| `vision_understanding` / `screen_coding` / `screen_debugging` | `/me/screen-vision/understand` |
| `translation` / `suggested_reply` | Language barrier routes |
| `resume_extraction` | Resume import analyze |

## Persistence

Table `ai_usage_events` (migration `0007_*`):

- Unique `attempt_id` (idempotent retries)
- Account ownership via `user_id`
- Optional token fields + `measurement_source` (`provider_reported` | `unavailable` | …)
- No prompts, answers, transcripts, screenshots, or secrets

## APIs

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/api/v1/me/usage/summary` | Signed-in user (own aggregates) |
| GET | `/api/v1/me/usage/events` | Signed-in user (bounded list) |
| GET | `/api/v1/admin/usage/summary` | Admin `analytics:read` |

Token sums exclude events with unavailable measurement metadata rather than inventing zeros.

## Out of scope

Quotas, entitlements, Stripe, pricing admin, feature flags, model routing, cost optimization, full analytics UI.
