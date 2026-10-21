# ORVAYA Adversarial QA — Phase 4  
# AI Engine, Audio Capture, Transcription, Screen Understanding, Conversation State, and Multilingual Failure Testing

**Date:** 2026-10-18  
**Base HEAD:** `c2b7874` (`main`)  
**Git commit created this phase:** none  
**Working tree:** dirty (branding/UI + Phases 1–3 artifacts preserved)

Preserved prior artifacts:

- `phase-1-baseline.md`, `phase-1-scenario-matrix.md`, `phase-1-inventory.json`
- `phase-2-baseline-remediation.md`
- `phase-3-auth-authorization-security.md`

This phase does **not** claim live microphone reliability, live provider quality, translation semantic accuracy, or production readiness.

All AI/provider/media results below are from **deterministic mocks / synthetic fixtures** unless explicitly marked otherwise.

---

## 1. Working Tree Preservation

Pre-execution checks:

- `git status --short` — dirty tree with branding/UI, Phase 1–3 QA docs, Phase 2/3 auth fixes
- `git rev-parse HEAD` → `c2b7874e85dd9e6c87fbabb3924552014a58a0af`
- Branch: `main`
- No `git reset` / `clean` / `stash` / commit / push
- Live Paddle billing not enabled; no production DB operations

Phase 4 edits were limited to:

- Desktop assistance stale-request handling
- Fake answer engine abort-during-delay fidelity
- New/extended unit tests (API, desktop, AI package)
- This report

---

## 2. Core Pipeline Inventory

| Capability | Primary paths | Existing tests (pre-Phase 4) | Phase 4 additions |
| --- | --- | --- | --- |
| Assistance context / concurrency | `apps/api/src/modules/realtime/assistance-context.ts`, `assistance-handler.ts` | Integration only (`assistance.integration.test.ts`) | **New** `assistance-context.test.ts` (7) |
| Answer generation | `packages/ai/src/answer/*`, `FakeAnswerEngine` | Malformed JSON, rate limit, pre-abort | Abort mid-delay + assistance cancel mid-generate |
| Desktop suggestion state | `use-desktop-assistance.ts` | Basic suggestion render | Stale requestId ignore + sync `publish` fix |
| Mic capture | `microphone-capture.ts` | Worklet graph (2) | Permission denied, track ended, double-start (→5) |
| Screen vision service | `screen-vision-service.ts` | Integration + AI vision unit | **New** invalid PNG / abort / empty output (4) |
| Screen capture (Electron) | `screen-capture-handlers.ts` | Timeout, busy, sanitize (existing) | Relied on existing suite |
| Detection / turns | `packages/ai/src/detection/*` | Unit + assistance orchestration | Relied on existing |
| Multilingual | `translate/*`, language-barrier API/desktop | Cancel, skip same-language, coalescing | Unicode/RTL failure + CJK success fixtures |
| Profile / resume trust | `profile-context.ts`, `resume-extraction.ts` | Untrusted resume markers | Injection-like profile → still labeled untrusted |
| Metering | `metered-provider.ts` | Cancelled without invented tokens | Relied on existing (5) |

Asynchronous boundaries of note:

1. Electron renderer protocol messages → `pendingRequestId` / suggestion UI  
2. API `AssistanceContextRegistry` (`generationSeq`, `AbortController`, per-stream + global caps)  
3. AI `abortSignal` through detection → answer → vision / translation  
4. Screen capture main-process timeouts vs renderer request generation counters  

---

## 3. AI Provider and Answer Generation

Exercised with **FakeTextModelProvider / FakeAnswerEngine / FakeConversationAssistanceService** (no live OpenAI):

| Scenario | Result |
| --- | --- |
| Valid response | PASS (existing) |
| Empty / malformed JSON | PASS → `ASSISTANCE_INVALID_MODEL_OUTPUT` |
| Rate limit mapping | PASS → `ASSISTANCE_RATE_LIMITED` |
| Pre-aborted signal | PASS → `ASSISTANCE_CANCELLED` |
| Abort during delayed generate | PASS (FakeAnswerEngine now aborts mid-`delayMs`) |
| Assistance cancel mid-flight | PASS (`openai-assistance.test.ts`) |
| Vision invalid PNG | PASS (no engine call) |
| Vision abort in flight | PASS |
| Metering cancel without invented tokens | PASS (existing) |

**Not claimed:** live provider timeouts, real 429 storms, multi-provider fallback under production credentials.

---

## 4. Conversation Races and Session State

### DEF-P4-01 (confirmed + fixed)

After a newer request completed (`pendingRequestId = null`), a late suggestion for an older `requestId` was accepted because the stale filter only compared when `pending` was set.

Additionally, `publish()` only updated `snapshotRef` inside a batched `setState` updater, so a stale **delta in the same turn as status** could paint briefly before the newer completion overwrote it.

**Fix:**

- `isStaleAssistanceRequest()` — reject non-pending and non-current-suggestion requestIds  
- Synchronous `snapshotRef` update in `publish()`; stop clobbering the ref from React state each render  

**Regression:** `use-desktop-assistance.test.tsx` — “ignores stale suggestion traffic after a newer request is pending or completed”

### Registry races (unit)

- Overlap `beginGeneration` blocked until `endGeneration`  
- Global concurrent cap across streams  
- Per-stream rate window without retry storm  
- `abortActiveGeneration` preserves pending auto turn; `cancelActive` clears timers  

---

## 5. Audio Capture and Transcription

**Mocked only** (`getUserMedia` / `AudioContext` stubs):

| Scenario | Result |
| --- | --- |
| Permission `NotAllowedError` | `permission-denied`, not left recording |
| Track `ended` mid-session | `device-unavailable` + stop/cleanup |
| Overlapping `start()` while recording | Second start ignored (single getUserMedia) |
| Suspended AudioContext resume | Existing PASS |
| Live mic / system audio / OS permission UI | **BLOCKED** (no hardware harness run) |

API transcription integration (auth, stop, socket cleanup) remains covered by existing suite; not re-executed as live media.

---

## 6. Screen Capture and Vision

| Layer | Coverage | Mode |
| --- | --- | --- |
| Main capture handlers | Timeout, busy, malformed, oversized PNG (existing) | Mock Electron |
| `ScreenVisionService` | Bad magic, undersized, abort, invalid model output | Injected FakeAnswerEngine |
| Desktop screen-capture hook | Stale capture / IPC failures (existing) | Unit |
| Live display picker / real screenshots to providers | **BLOCKED** | — |

No personal screen content was captured or sent to external providers.

---

## 7. Question Detection and Multilingual Assistance

- Detection: existing unit + incomplete-heuristic coverage retained; no detector threshold retuning.  
- Translation: abort, same-language skip, rate/failure reject (existing); **added** Unicode/RTL source preservation on failure and CJK successful mock translate.  
- Language-barrier desktop session generation clear / dedupe: existing tests.  
- **Not claimed:** semantic translation quality or live multilingual provider accuracy.

---

## 8. Profile Context and Prompt-Injection Testing

| Case | Result |
| --- | --- |
| Resume text with “ignore instructions” | Already marked `BEGIN UNTRUSTED RESUME TEXT` (existing) |
| Profile facts with injection-like prose | Formatted with **untrusted** banner; content preserved as user data, not elevated to system policy |
| Missing / empty / oversized profile | Existing bounded selection |

This verifies **trust labeling and scoping**, not that a live model is immune to injection.

---

## 9. Cancellation, Metering, and Resource Cleanup

- Registry abort frees concurrency slots without double-counting (`globalActive` math).  
- Mic `dispose()` / track-end stop tear down streams.  
- Metered provider cancelled outcome does not invent token zeros (existing).  
- FakeAnswerEngine abort during delay prevents post-cancel completion in tests.

Ambiguity documented: once a live HTTP provider request is in flight, local abort cannot guarantee the upstream bill; metering follows what the app observes (cancelled vs succeeded).

---

## 10. Confirmed Defects and Fixes

### DEF-P4-01 — MEDIUM — Confidence: high

| Field | Detail |
| --- | --- |
| **Subsystem** | Desktop assistance protocol state (`use-desktop-assistance.ts`) |
| **Preconditions** | Stream ready; automatic suggestion protocol messages |
| **Reproduction** | Status `generating` for request B → delta/suggestion for older request A after B completed (or same-turn stale delta) |
| **Expected** | Only B’s answer is shown; A never paints |
| **Actual** | Late A suggestion accepted when `pendingRequestId` was null; same-turn stale delta could briefly apply before B completed |
| **Root cause** | Incomplete stale filter; `snapshotRef` lagged behind batched `setState` |
| **Impact** | Incorrect answer association / flicker; possible wrong answer shown for an older question |
| **Fix status** | Fixed + regression test |
| **Evidence** | Desktop unit suite PASS (204); stale test no longer logs `first_answer_delta` for older id |

No CRITICAL/HIGH defects confirmed in Phase 4 mock scope.

---

## 11. Automated Test Results

| Command | Exit | Counts |
| --- | --- | --- |
| `pnpm --filter @project/ai test` | 0 | **258** passed / 38 files |
| `pnpm --filter @project/desktop test` | 0 | **204** passed / 51 files (was 200 in Phase 3 report) |
| `pnpm --filter @project/api exec vitest run` (Phase 4 unit subset) | 0 | **13** (7 registry + 4 vision + 2 language-barrier) |
| `pnpm --filter @project/api test` | 0 | **233** passed / 54 files (was 222 in Phase 3 report; +11 from new unit files) |
| `pnpm typecheck` | 0 | 38/38 tasks |
| `pnpm lint` | 0 | 38/38 tasks |
| `pnpm db:check` | 0 | OK |

Focused new/changed files:

- `apps/api/src/modules/realtime/assistance-context.test.ts` — 7  
- `apps/api/src/modules/screen-vision/screen-vision-service.test.ts` — 4  
- `apps/desktop/.../use-desktop-assistance.test.tsx` — +1 race case  
- `apps/desktop/.../microphone-capture.test.ts` — +3 failure cases  
- `packages/ai` — cancel mid-generate, profile injection labeling, Unicode translation fixtures  

---

## 12. Live/Hardware Tests Skipped or Blocked

| Item | Status | Prerequisite |
| --- | --- | --- |
| Physical microphone / system-audio capture | BLOCKED | Authorized desktop E2E + OS permissions |
| Live OpenAI (or other) answer/vision/transcription | BLOCKED | Non-prod key, budget cap, explicit enable |
| Live translation quality assessment | BLOCKED | Human/eval harness + live provider |
| Real screen capture of host desktop | SKIPPED | Privacy; synthetic PNG only |
| Multi-display / device disappearance OS races | BLOCKED | Hardware matrix |

Mocks must not be reported as live integration success.

---

## 13. Remaining Risks

- API assistance **handler** overlap (manual abort superseding auto) still lacks a dedicated WebSocket integration stress case beyond registry unit coverage.  
- `use-desktop-screen-vision` hook lacks a dedicated stale-generation unit file (service + capture handlers cover neighboring layers).  
- Uncertain upstream provider outcomes vs metering remain policy-sensitive under real networks.  
- Commercial free/pro entitlement matrix, chaos/backup, and full quota stress remain later phases.  
- Live media and provider outages remain unproven in this environment.

---

## 14. QA Artifact Path

`docs/development/adversarial-qa/phase-4-ai-audio-screen-multilingual.md`

Earlier phases untouched aside from coexistence in the same directory.

---

## 15. Git Status — No Commit

- HEAD remains `c2b7874` on `main`  
- Working tree remains dirty  
- **No commit, push, deploy, or installer publish** performed in Phase 4  
- Live billing controls unchanged  

---

## Acceptance checklist

- [x] Core AI/audio/vision/conversation/multilingual pipelines inspected  
- [x] Provider error/malformed/cancel tested with fakes  
- [x] Stale answer / request association regression tests  
- [x] Conversation interleaving registry + desktop protocol races  
- [x] Audio failure paths with mocked devices  
- [x] Screen vision failure paths with synthetic PNG  
- [x] Multilingual fixtures (config-derived; not quality claims)  
- [x] Profile/resume trust-boundary tests  
- [x] Cancel / metering interactions checked  
- [x] Confirmed defect fixed where safe (DEF-P4-01)  
- [x] Relevant suites executed and recorded  
- [x] Live/hardware distinguished from mocks  
- [x] Phase 4 report created  
- [x] Prior user changes + QA artifacts preserved  
- [x] Live billing / production unchanged  
- [x] No Git commit  
