# AI cost optimization (M54)

Measurement-driven reduction of avoidable AI provider spend. Distinct from M53 (app performance), M37 (usage ledger), M38 (quotas), M41 (model routing), and M59–M61 (billing).

## Baseline methodology

Environment: local repository audit after M53 (`a5b1d46`), deterministic fixtures and code-path inspection. Live provider billing and production traffic were **not** available for monetary validation.

| Cost driver | Evidence | Denominator |
| --- | --- | --- |
| Timeout → routed fallback | `FALLBACK_ELIGIBLE` included `timeout`; each fallback is a new M37 attempt | Provider attempts per failed operation |
| HTTP requestId retries | Screen-vision / language-barrier accepted duplicate UUID posts without coalescing | Provider attempts per logical `requestId` |
| Resume re-analyze | `analyze` allowed `status=analyzed` to call the provider again | Attempts per import analysis |
| Detection output budget | Default `maxOutputTokens / 2` (e.g. 1000 when answer budget is 2000) for small JSON | Output tokens reserved per detection |
| Screen prompt duplication | Coding/debugging answer input repeated produce/boundary lines already in guidance | Prompt characters per screen request |

Comparable monetary cost was **not** computed: no authoritative pricing catalogue is configured. Unit usage remains authoritative in M37; `estimateUsageCost` returns `unknown` without verified rates.

## Optimizations implemented

1. **Uncertain-outcome fallback gate** — `timeout` removed from fallback-eligible categories so a timed-out attempt does not automatically start a second billable model.
2. **HTTP AI request coalescing** — process-local in-flight + 60s success TTL keyed by `scope:userId:requestId` (screen vision, language barrier) or `userId:importId` (resume analyze). Failures are not retained. Distinct users/request ids remain independent.
3. **Resume analyze short-circuit** — already-analyzed imports with a structured draft return without a new provider call.
4. **Detection output cap** — default detection `maxOutputTokens` capped at `384` (still bounded by the answer budget).
5. **Screen prompt dedupe** — removed duplicated closing instructions from screen coding/debugging answer input (policy guidance remains the single source).
6. **Cost estimate helper** — `estimateUsageCost` separates measured units from optional rates; missing rates/usage → `unknown`, never silent zero money.

Application-level semantic answer caching was **not** implemented (privacy, staleness, and accounting risk). Provider-native prompt caching was not enabled beyond existing M37 capture of `cached_input_tokens` when the provider reports them.

## Before / after (deterministic)

| Scenario | Before | After |
| --- | --- | --- |
| Timeout with configured fallback, no partial output | 2 provider attempts | 1 attempt |
| Concurrent identical screen-vision `requestId` | 2 understands | 1 understand |
| Re-POST successful language-barrier `requestId` within TTL | 2 translations | 1 translation |
| Analyze already-analyzed resume | 2 extractions | 0 additional |
| Detection with `maxOutputTokens=2000` | detection budget 1000 | detection budget 384 |

Live token/cost deltas were not measured (no provider credentials exercised for this milestone).

## Configuration

- Coalescer TTL: 60s success reuse (process-local; not shared across API instances).
- Detection default: `DEFAULT_DETECTION_MAX_OUTPUT_TOKENS = 384` (overridable via `detectionMaxOutputTokens`).
- Pricing: optional rates only; do not hardcode unverified provider prices into the app.

## Tests

```bash
pnpm --filter @project/models exec vitest run src/router.test.ts
pnpm --filter @project/ai exec vitest run src/routing/routed-text-provider.test.ts src/cost/estimate-usage-cost.test.ts src/assistance/openai-assistance.test.ts src/answer/screen-coding-policy.test.ts
pnpm --filter @project/api exec vitest run src/lib/ai-request-coalescer.test.ts
```

## Safety / ownership

- M37 attempt attribution and idempotent ledger writes unchanged; coalescing prevents a second attempt rather than rewriting history.
- M38 quotas, M39 flags, M40 prompts, M41 catalog/policy ownership preserved (fallback eligibility only tightened).
- No prompts/transcripts/screenshots in coalesce keys or cost diagnostics.
- Missing usage or pricing remains unknown, never treated as free.

## Limitations

- Multi-instance API deployments do not share the in-memory coalescer (each process still benefits locally).
- No authoritative price table or invoice reconciliation.
- Detect+answer remain two intentional provider calls for assistance quality.
- Live provider and billing validation not performed in M54.
