# Conversation assistance (M15 + M17)

Context-aware reply suggestions for the authenticated desktop shell, built on M13 realtime and M14 finalized transcripts.

## Architecture

1. Desktop captures audio and receives `transcript.final` events (unchanged M14 path).
2. The API keeps a **transient in-memory** bounded segment buffer per transcription stream.
3. Assistance requests use the existing authenticated WebSocket (`/api/v1/realtime`).
4. **M15** `QuestionDetectionService` decides whether a reply is warranted, whether the utterance is complete, and extracts question text.
5. Incomplete or ambiguous finalized turns enter a bounded **continuation window** (`ASSISTANCE_CONTINUATION_WINDOW_MS`, default 2s) with status `awaiting_continuation`. Related finals are merged chronologically and reassessed; unrelated later turns are not merged indefinitely.
6. **M17** `AnswerEngine` runs only after M15 reports a complete, eligible question (automatic mode). Partial transcript deltas never dispatch answers.
7. **M18** humanization policy is applied inside that same answer request (prompt/style guidance) — no default second rewrite call. See [answer-humanization.md](./answer-humanization.md).
8. Validated answers return as `assistance.suggestion` (never as transcript text), optionally with `questionId` / `sourceQuestionText`.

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

Desktop UI: Profile and Settings icons live in the shell header. Assistance preferences (automatic toggle, mode, style, language) and audio-source selection live in the **Settings** view. The Assistant view uses two replace-in-place panels (transcription + answer), not a chat timeline.

Automatic answers default **on** for new installations (no saved preference). Disclosure must still be acknowledged before the server receives `automaticEnabled: true`. Preferences persist in renderer `localStorage` (`desktop.assistance.preferences.v1`) and never overwrite an explicit saved `false`.

### Turn completion (M14 endpointing + M15 completeness)

- Client speech-end uses the **selected** capture source with adaptive RMS energy, hysteresis, and trailing silence (`TRANSCRIPTION_COMMIT_SILENCE_MS`, default 1000 ms). Short pauses cancel the end-candidate when speech resumes; silence commit is a candidate boundary, not proof the question is complete.
- M15 `utteranceCompleteness`: `complete` | `incomplete` | `not_eligible` | `ambiguous`. Automatic M17 requires `complete` + eligible.
- Incomplete/ambiguous turns do **not** mark the segment evaluated until the continuation window expires or a later reassessment completes.
- Complete eligible questions dispatch M17 immediately (no extra incomplete-turn delay).

### Automatic consecutive questions

- Deduplication is per finalized segment id (`evaluatedSegmentIds`), not a session-wide one-shot flag.
- While a generation is in flight, a newer eligible segment is deferred (`pendingAutoSegmentId`) and drained when the active request ends.
- Defaults: `ASSISTANCE_AUTO_DEBOUNCE_MS=50`, `ASSISTANCE_AUTO_COOLDOWN_MS=250`, `ASSISTANCE_CONTINUATION_WINDOW_MS=2000`.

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

Configurable via `ASSISTANCE_*` env vars: request timeout, output tokens, context size, auto debounce/cooldown, per-stream and global concurrency, per-window generation caps.

## Limitations

- Language matching depends on provider language hints and model behavior; not claimed perfect.
- Personal facts are never invented; placeholders may appear when details are missing.
- Suggestions are for user review only — the app does not type or speak them into other apps.
