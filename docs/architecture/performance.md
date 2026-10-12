# Application performance (M53)

Measurement-driven, targeted optimizations. Distinct from M54 (AI cost), M55 (infra), and M51 (observability platform).

## Baseline findings (local code audit + deterministic checks)

Environment: Windows 10, repository at M52 tip, no production load data.

| Bottleneck | Evidence | Target |
| --- | --- | --- |
| Privacy export N+1 turn queries | `build-export.ts` looped `await` per session (up to 200) | 1 batched `IN` query |
| Product analytics `summarize` serial aggregates | 4 sequential `count/groupBy` over same range | `Promise.all` |
| Conversation detail duplicate session read + unbounded turns | `listTurnsForSession` re-fetched ownership; no limit | Skip verified lookup; cap 500 |
| Conversation search unbounded distinct | `selectDistinct` without limit | Cap 500 session ids |
| Admin support diagnostics serial reads | Sequential user/session/device/usage/audit | `Promise.all` |
| Admin overview duplicate `/admin/me` | Shell + dashboard both fetched | Context reuse |
| Product analytics dashboard double load | `customFrom`/`customTo` in effect deps | Preset-only auto-load |
| Hot-path analytics consent | Separate user + consent reads on ingest | Single users-row read |
| Desktop history list on auth | Fetched before History tab | Lazy when `activeView === 'history'` |
| Desktop device register fan-out | Concurrent `getSnapshot` duplicates | In-flight promise dedupe |
| Web dashboard waterfall | Profile awaited before parallel lists | Profile in `Promise.all` |
| `hasFeatureEvent` lookup | Filter by user + event name | Index `(user_id, event_name)` |

## Changes implemented

1. **DB / privacy:** Batched export turns; conversation turn/search caps; product-analytics aggregate concurrency; migration `0016_product_analytics_user_name_idx`.
2. **API:** Parallel admin support diagnostics; merged analytics consent/active check on ingest/getConsent; conversation detail ownership skip.
3. **Admin UI:** `AdminMeProvider`; product-analytics preset-only auto-fetch.
4. **Desktop:** Deferred history list; device registration in-flight dedupe.
5. **Web:** Dashboard concurrent profile+lists.

## Validation

Deterministic source/limit assertions:

```bash
pnpm --filter @project/db exec vitest run src/privacy/build-export.perf.test.ts src/repositories/conversation-history.perf.test.ts src/repositories/product-analytics.perf.test.ts
```

Comparable wall-clock timings were **not** claimed for CI: local RTT and dataset size vary. Gains for export/admin diagnostics are structural (query count / concurrency), verified by code assertions and existing functional tests.

## Safety

- No AI prompt/model/routing/cost changes.
- M37 metering, M50 deletion, M51 redaction, M52 consent semantics preserved.
- Conversation detail still ownership-scoped; turn cap is a server-side bound (older turns remain listable via additional requests in a future milestone if needed).
- Index migration is additive and non-destructive.

## Remaining limitations

- No production EXPLAIN or load-test numbers.
- Web dashboard still transfers full session/device lists for counts (counts-only API not added).
- Electron cold-start deferral of IPC registration not attempted (higher risk).
- Quota multi-metric serial sums left unchanged (correctness-sensitive).
