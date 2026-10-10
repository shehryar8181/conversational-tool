# Conversation assistance (M15 + M17)

Context-aware reply suggestions for the authenticated desktop shell, built on M13 realtime and M14 finalized transcripts.

## Architecture

1. Desktop captures audio and receives `transcript.final` events (unchanged M14 path).
2. The API keeps a **transient in-memory** bounded segment buffer per transcription stream.
3. Assistance requests use the existing authenticated WebSocket (`/api/v1/realtime`).
4. **M15** `QuestionDetectionService` decides whether a reply is warranted and extracts question text.
5. **M17** `AnswerEngine` generates a validated answer through the M16 `TextModelProvider` (OpenAI Responses API + Structured Outputs).
6. Validated answers return as `assistance.suggestion` (never as transcript text), optionally with `questionId` / `sourceQuestionText`.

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
Server → client: `assistance.status`, `assistance.suggestion`, `assistance.skipped`, `assistance.error`

Automatic mode requires `disclosureAcknowledged: true`. Manual “Suggest response” works while automatic is off.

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
