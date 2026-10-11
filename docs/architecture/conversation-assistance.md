# Conversation assistance (M15 + M17)

Context-aware reply suggestions for the authenticated desktop shell, built on M13 realtime and M14 finalized transcripts.

## Architecture

1. Desktop captures audio and receives `transcript.final` events (unchanged M14 path).
2. The API keeps a **transient in-memory** bounded segment buffer per transcription stream.
3. Assistance requests use the existing authenticated WebSocket (`/api/v1/realtime`).
4. **M15** `QuestionDetectionService` decides whether a reply is warranted, whether the utterance is complete, and extracts question text.
5. Incomplete or ambiguous finalized turns enter a bounded **continuation window** (`ASSISTANCE_CONTINUATION_WINDOW_MS`, default 3.5s) with status `awaiting_continuation`. Related finals are collected on a pending logical-turn buffer and reassessed together; unrelated later turns are not merged indefinitely.
6. **M15** evaluates the **complete assembled logical question** (chronological turn segments), not each audio fragment in isolation. Detection may return a provisional `questionText` while incomplete; authoritative answering waits for `utteranceCompleteness=complete`.
7. **M17** `AnswerEngine` runs only after M15 reports a complete, eligible question (automatic mode). Partial transcript deltas never dispatch answers. The answer request snapshot uses the full source question; older context is reduced before the current question when budgets are tight. Over-limit questions fail with `ASSISTANCE_QUESTION_TOO_LONG` (no silent prefix truncation).
8. **M18** humanization policy is applied inside that same answer request (prompt/style guidance) — no default second rewrite call. See [answer-humanization.md](./answer-humanization.md).
9. **M19** optionally attaches selected user-owned professional profile facts when personalization is enabled (server-loaded by session user id). See [user-context-profile.md](./user-context-profile.md).
10. **M20** Behavioral Interview Mode (`behavioral_interview`) adds STAR-oriented answer guidance for personal-experience questions inside the same M17 request — no second classifier. See [behavioral-interview-mode.md](./behavioral-interview-mode.md).
11. **M21** Technical Interview Mode (`technical_interview`) adds conceptual technical-answer guidance inside the same M17 request — no second classifier. See [technical-interview-mode.md](./technical-interview-mode.md).
12. **M22** System Design Mode (`system_design`) adds architecture-reasoning guidance inside the same M17 request — no second classifier. See [system-design-mode.md](./system-design-mode.md).
13. **M23** Coding Mode (`coding`) adds coding-interview solution guidance inside the same M17 request — no second classifier. See [coding-interview-mode.md](./coding-interview-mode.md).
14. **M24** Debugging Mode (`debugging`) adds evidence-based diagnostic guidance inside the same M17 request — no second classifier, and no M25–M29 screen/vision or code-execution workflows. See [debugging-interview-mode.md](./debugging-interview-mode.md).
15. **M25** Screen Capture adds local, user-initiated screen/window snapshots in the desktop assistant (transient preview only; no AI upload). See [screen-capture.md](./screen-capture.md).
16. Validated answers return as `assistance.suggestion` (never as transcript text), optionally with `questionId` / `sourceQuestionText`.

Provider credentials (`OPENAI_API_KEY`) stay server-only. Electron never contacts OpenAI. See [ai-provider-abstraction.md](./ai-provider-abstraction.md) and [ai-answer-engine.md](./ai-answer-engine.md).

## Models

| Setting               | Purpose                         | Default               |
| --------------------- | ------------------------------- | --------------------- |
| `AI_TEXT_PROVIDER`    | Text provider id (M16)          | `openai`              |
| `TRANSCRIPTION_MODEL` | Realtime transcription          | `gpt-live-transcribe` |
| `OPENAI_MODEL`        | Text assistance (Responses API) | `gpt-4.1-nano`        |

Do not use the transcription model for text generation.

## Protocol (v1 additive)

Client → server: `assistance.configure`, `assistance.request`  
Server → client: `assistance.status`, `assistance.suggestion`, `assistance.suggestion_delta`, `assistance.skipped`, `assistance.error`

Automatic mode requires `disclosureAcknowledged: true`. Manual “Suggest answer” works while automatic is off.

Desktop UI: Profile and Settings icons live in the shell header. The Profile menu opens the optional professional-profile form. Assistance preferences (automatic toggle, profile personalization toggle, mode, style, language) and audio-source selection live in the **Settings** view. The Assistant view uses two replace-in-place panels (transcription + answer), not a chat timeline.

**UI preview vs authoritative context:** the transcription box shows a scrollable active-utterance preview (finalized turn segments + live partial). Filling the visible height scrolls; it must not delete earlier clauses. Authoritative question context for M15/M17 is the server-side pending logical-turn buffer / answer request snapshot — never the textarea/DOM string alone. After an answer completes, a new distinct utterance replaces the previous turn in the preview.

Automatic answers default **on** for new installations (no saved preference). Disclosure must still be acknowledged before the server receives `automaticEnabled: true`. Preferences persist in renderer `localStorage` (`desktop.assistance.preferences.v1`) and never overwrite an explicit saved `false`.

### Turn completion (M14 endpointing + M15 completeness)

- Client speech-end uses the **selected** capture source with adaptive RMS energy, hysteresis, and trailing silence (`TRANSCRIPTION_COMMIT_SILENCE_MS`, default 1000 ms). Short pauses cancel the end-candidate when speech resumes; silence commit is a candidate boundary, not proof the question is complete.
- M15 `utteranceCompleteness`: `complete` | `incomplete` | `not_eligible` | `ambiguous`. Automatic M17 requires `complete` + eligible.
- Incomplete/ambiguous turns do **not** mark the segment evaluated until the continuation window expires or a later reassessment completes.
- Complete eligible questions dispatch M17 immediately (no extra incomplete-turn delay).

### Automatic consecutive questions

- Deduplication is per finalized segment id (`evaluatedSegmentIds`), not a session-wide one-shot flag.
- While a generation is in flight, a newer eligible segment is deferred (`pendingAutoSegmentId`) and drained when the active request ends.
- Defaults: `ASSISTANCE_AUTO_DEBOUNCE_MS=50`, `ASSISTANCE_AUTO_COOLDOWN_MS=250`, `ASSISTANCE_CONTINUATION_WINDOW_MS=3500`.

### Streaming

When the OpenAI adapter supports Responses streaming, answer text may arrive as `assistance.suggestion_delta` events before the final `assistance.suggestion`. Detection remains a non-streaming structured call.

### Latency diagnostics (content-free)

Server logs `assistance-latency-stage` (`detection_complete`, `first_answer_delta`) and includes `detectionMs` / `firstDeltaMs` on `assistance-suggestion-completed`. Desktop DEV consoles emit `[desktop-assistance] latency` for generation start, first rendered delta, and completed answer. No transcript, answer text, or prompts are logged.

Measured local targets after this integration (dev machine; excludes provider network variance):

| Stage                                 | Target                        | Notes                                         |
| ------------------------------------- | ----------------------------- | --------------------------------------------- |
| Final transcript → detection dispatch | ≤ 300 ms p95 local            | Debounce default 50 ms + scheduling           |
| Complete → M17 local dispatch         | ≤ 300 ms p95 after ready      | Excludes incomplete continuation window       |
| First visible answer delta            | Aim ≤ 2.5 s after dispatch    | Provider-bound; document actual smoke timings |
| Consecutive distinct questions        | Second answer without restart | Covered by API integration test               |

## Modes and styles

Modes: `general`, `interview`, `meeting`, `client_call`, `language_support`  
Styles: `concise`, `balanced`, `detailed`  
Language: `same` (match conversation when available) plus presets including English and Urdu.

Preferences are session memory only (no DB migrations in M15).

## Privacy

- No audio, transcript, or suggestion persistence (Postgres/Redis/files/logs).
- Logs may include counters, durations, error codes, and IDs — never content.
- Context clears on stream stop, disconnect, session invalidation, and sign-out.

## Limits

Configurable via `ASSISTANCE_*` env vars: request timeout, output tokens (default 1200; simple questions use a smaller adaptive budget, complex questions use the full ceiling), context size, suggestion length (default 4000), auto debounce/cooldown, continuation window, per-stream and global concurrency, per-window generation caps.

Source-question protocol bound: `ASSISTANCE_MAX_SOURCE_QUESTION_LENGTH` = 1500 (aligned with M15/M17 question bounds). Diagnostics may log `sourceQuestionChars` / token-budget decisions without logging transcript text.

## Limitations

- Language matching depends on provider language hints and model behavior; not claimed perfect.
- Personal facts are never invented; placeholders may appear when details are missing.
- Suggestions are for user review only — the app does not type or speak them into other apps.
- Extremely long questions above the configured character bound are rejected explicitly rather than answered from a truncated suffix.
- Live Windows microphone verification is still required to confirm end-to-end provider behavior beyond automated tests.
