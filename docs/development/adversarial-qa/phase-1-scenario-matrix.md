# ORVAYA Phase 1 — worst-case scenario matrix

Statuses: **PLAN** (document only) · **SAFE_NOW** (can automate locally) · **NEEDS_ISOLATION** · **NEEDS_AUTH** (operator / live) · **BLOCKED_BY_POLICY**

Severity: CRITICAL / HIGH / MEDIUM / LOW / INFO

| ID | Scenario | Sev | Status | Preconditions | Inject | Expected | Data integrity | Security | Logging | Recovery | Cleanup | Proposed test | Phase |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| WC-01 | AI provider down mid-answer (multi-user) | HIGH | SAFE_NOW | Fake/timeout provider | Fail all provider calls | Safe client error; no crash | No phantom usage for unsent work | Auth still enforced | Redacted error events | Retry/backoff | N/A | Extend assistance integration with forced provider fail | 4 |
| WC-02 | Provider timeout after possible upstream accept | HIGH | SAFE_NOW | Uncertain outcome fixture | Timeout after create | Uncertain path; no blind retry | Idempotent attempt IDs | No client-forced complete | Bounded codes | Manual reconcile | N/A | Billing uncertain + AI uncertain parallels | 4/6 |
| WC-03 | Redis unavailable during jobs | HIGH | NEEDS_ISOLATION | Stop Redis mid-suite | Kill Redis container briefly | Ready fail; jobs fail safely | No FLUSHALL; namespaced queues | No secret leak | Worker error states | Restart Redis + worker | Restart infra | Chaos script on disposable Redis | 5 |
| WC-04 | Postgres restart during webhook/session | CRITICAL | NEEDS_ISOLATION | Isolated `*_test` DB | Restart Postgres | Webhook pending/retry; session errors | No partial entitlement without commit | Account isolation holds | Correlation IDs | Paddle retry / reconnect | Truncate test DB | Integration with controlled restart | 5 |
| WC-05 | Migration fails mid-upgrade | CRITICAL | NEEDS_ISOLATION | Disposable DB clone | Break migration | Fail closed; no silent half-schema | Document forward-fix | No prod target | Explicit error | Restore drill | Drop disposable | Ops script against clone | 9 |
| WC-06 | Desktop close during audio capture | HIGH | NEEDS_AUTH / hardware | Desktop build | Kill app mid-capture | Clean IPC shutdown; no orphaned streams | No orphaned server sessions indefinitely | Preload still locked | Main logger safe | Relaunch | N/A | Desktop E2E + manual smoke | 7 |
| WC-07 | Mic disconnect mid-transcription | HIGH | NEEDS_AUTH | Real/fake device | Unplug / mock disconnect | User-visible failure; stop stream | Partial transcript retained per policy | Permissions | Safe codes | Reconnect flow | N/A | Desktop unit + manual | 4/7 |
| WC-08 | New question while answer generating | HIGH | SAFE_NOW | Assistance fakes | Overlap requests | Coalesce/cancel per product rules | Correct answer↔question binding | Auth | No cross-user | Cancel previous | N/A | API coalescer + realtime tests | 4 |
| WC-09 | Concurrent duplicate/out-of-order Paddle webhooks | CRITICAL | SAFE_NOW | Existing fixtures | Replay + reorder | Idempotent; no status regression | Entitlements match latest occurrence | Sig verify | No raw payload logs | Pending retry | Truncate paddle tables | Existing lifecycle tests + expand concurrency | 6 |
| WC-10 | Usage metering write fails after AI success | HIGH | SAFE_NOW | Inject DB fail on persist | Fail usage job | Response may complete; metering retries; no double charge | Attempt idempotency | No cross-account | Job failure visible | Replay job | N/A | usage-persist integration fault injection | 5/6 |
| WC-11 | Cross-account history access | CRITICAL | SAFE_NOW | Two users | Swap session IDs in API | 404/403 | Zero leakage | BOL A | Audit if admin | N/A | N/A | Expand conversation-history IDOR cases | 3 |
| WC-12 | Non-admin hits admin API | HIGH | SAFE_NOW | User cookie | Call admin routes | 403 | No mutation | Role checks | Safe | N/A | N/A | admin-authorization integration | 3 |
| WC-13 | Resume prompt-injection document | HIGH | SAFE_NOW | Malicious PDF/text | Upload crafted resume | Extraction sandboxed; no privileged tool exec | Isolation | Prompt hygiene | Redacted | Reject/quarantine | Delete import | Resume import adversarial fixtures | 3/4 |
| WC-14 | Quota bypass via parallel expensive ops | HIGH | SAFE_NOW | Low quota policy | Parallel requests | Deny after limit | No negative quota | Server-side only | Meter accurate | N/A | Reset entitlements | Concurrent quota tests | 6 |
| WC-15 | Malformed/empty/oversized model output | MEDIUM | SAFE_NOW | Fake provider payloads | Empty/huge JSON | Safe error; no crash | No corrupt history | Size limits | Bounded | N/A | N/A | AI provider unit cases | 4 |
| WC-16 | Network flap desktop↔API | MEDIUM | SAFE_NOW | Mock IPC/network | Disconnect mid-call | Retry/offline UX | No duplicate side effects without idempotency keys | Session cookie rules | N/A | Reconnect | N/A | Desktop unit + E2E | 7 |
| WC-17 | Email fails on verify/reset | HIGH | SAFE_NOW | FakeEmail / unavailable | Fail sender | Non-enumerating UX; no 500 leak | Tokens not logged | Privacy | Delivery intent status | Retry transport | N/A | Auth + notifications tests | 3/9 |
| WC-18 | Backup not restorable | CRITICAL | NEEDS_AUTH | Disposable DB | Corrupt/restore wrong target | Restore refuses non-`*_restore` | Prod untouched | Path checks | Explicit fail | Fix backup | Drop restore DB | `prod:restore` drill | 9 |
| WC-19 | Incomplete live billing config | CRITICAL | BLOCKED_BY_POLICY | M61 false | Attempt live checkout | Checkout disabled | No live charge | Dual flags + matrix | Safe reasons | Keep sandbox | N/A | Config + cutover preflight | 6/9 |
| WC-20 | Cutover while gates blocked | CRITICAL | SAFE_NOW | Dirty/M61 false | `cutover:preflight --phase=b` | Refuse Phase B | No DNS/TLS change | Auth flags | Artifact truthful | Stay undeployed | N/A | Existing M62 script | 9 |

## Notes

- Prefer deterministic fakes; never enable live Paddle in QA phases without explicit dual authorization.
- WC-03/04/05 require disposable infrastructure — do not target shared/dev DBs casually.
- Commercial entitlement gap (default≡pro) is a **product/billing blocker**, not solved by more tests alone.
