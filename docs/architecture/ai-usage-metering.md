# AI usage metering (M37)

Trusted measurement of AI provider consumption. Does **not** enforce quotas (M38), bill customers (M59–M61), or build admin analytics dashboards (M43).

## Canonical path

```text
Trusted route / realtime handler
  → runWithAiUsageAttribution({ userId, feature, … })
    → createMeteredTextModelProvider(innerProvider)   # text generation
  → generate / generateStream (one attempt → one event)
  → UsageMeteringService.record (idempotent by attemptId)
  → ai_usage_events
       └─ on DB failure → BullMQ usage.persist (worker retry)
            └─ on enqueue failure → ai-usage-metering-gap (completeness uncertain)
```

Realtime transcription (M14) is metered separately on each `input_audio_transcription.completed` final (feature `realtime_transcription`), distinct from `:detect` / `:answer`.

Metering failures never convert a successful AI response into a user-visible generation failure, and never re-invoke the AI provider.

## Features instrumented

| Feature | Path |
| --- | --- |
| `realtime_transcription` | M14 OpenAI realtime transcription finals |
| `question_detection` / `answer_generation` | Realtime assistance (shared metered provider; inferred from `:detect` / `:answer`) |
| `vision_understanding` / `screen_coding` / `screen_debugging` | `/me/screen-vision/understand` |
| `translation` / `suggested_reply` | Language barrier routes |
| `resume_extraction` | Resume import analyze |

## Persistence

Table `ai_usage_events` (migrations `0007_*`, `0008_*`):

- Unique `attempt_id` (idempotent retries)
- Account ownership via `user_id`
- Optional token fields + optional `audio_duration_ms` + `measurement_source`
- No prompts, answers, transcripts, screenshots, or secrets

### Reliability boundary

1. Primary write: synchronous idempotent DB insert.
2. Transient DB failure: enqueue `usage.persist` (jobId = `usage-{attemptId}`) for bounded BullMQ retries.
3. If DB and enqueue both fail (or queue is disconnected): log `ai-usage-metering-gap` with `completeness: uncertain`. Exact lossless metering is **not** guaranteed when every persistence path is unavailable.

Missing usage is never persisted as zero.

## Transcription measurement notes

OpenAI may report either token usage or duration usage on `conversation.item.input_audio_transcription.completed`. When present, those values are recorded as provider-reported. When absent, the segment is still recorded with `measurement_source=unavailable` (consumption occurred; quantities unknown). Audio duration is **never** inferred from PCM byte length or transcript text.

## APIs

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/api/v1/me/usage/summary` | Signed-in user (own aggregates) |
| GET | `/api/v1/me/usage/events` | Signed-in user (bounded list) |
| GET | `/api/v1/admin/usage/summary` | Admin `analytics:read` |

Token sums exclude events with unavailable measurement metadata rather than inventing zeros.

## Out of scope

Quotas, entitlements, Stripe, pricing admin, feature flags, model routing, full analytics UI. Cost-efficiency work that consumes this ledger lives in [ai-cost-optimization.md](./ai-cost-optimization.md) (M54) and must not replace metering semantics.
