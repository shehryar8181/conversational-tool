# AI answer engine (M17) and humanization (M18)

Core answer generation for Interview AI Assistant. Converts an eligible M15 detection result into a validated answer using the M16 provider-neutral text interface. M18 improves delivery quality via prompt-level humanization on that same request.

## Separation of concerns

| Milestone | Responsibility                                                                              |
| --------- | ------------------------------------------------------------------------------------------- |
| M15       | Question / conversational-prompt detection (`shouldSuggest`, `triggerType`, `questionText`) |
| M16       | Provider-neutral `TextModelProvider` + OpenAI adapter                                       |
| M17       | Answer engine: generate one coherent answer for a detected question                         |
| M18       | Humanization policy inside the M17 generation request (no second rewrite call by default)   |
| M19+      | Profile intelligence, specialized modes (not in M17/M18)                                    |

See [answer-humanization.md](./answer-humanization.md) for M18 policy details.

## Pipeline

```text
Finalized transcript
  → M15 QuestionDetectionService
  → eligible detection (or manual request with context)
  → M17 AnswerEngine (+ M18 humanization instructions)
  → M16 TextModelProvider (single call)
  → validated answer
  → assistance.suggestion (authenticated realtime)
  → desktop answer panel
```

Automatic evaluation runs detection first. If detection skips, no answer call is made. Manual “Suggest answer” may still generate from meaningful finalized context when automatic detection would skip.

## Contracts

### `AnswerGenerationRequest`

- `questionId`, `requestId`
- `questionText` (bounded)
- `triggerType` (not `none`)
- conversation mode / response style / output language
- optional `languageHint` from transcript/detection metadata
- bounded finalized `segments` in chronological order
- optional `abortSignal`
- optional `onDelta` for provider-neutral streaming

### `AnswerGenerationResult`

- `answerId`, `questionId`, `status`
- `answerText` (bounded, non-empty)
- optional `responseLanguage`
- `requiresPersonalization`
- optional provider usage metadata (server-only diagnostics)

Answers use structured JSON schema validation even when the provider claims schema-constrained output. Empty, oversized, or malformed output is rejected — no fake fallback answers.

OpenAI Responses Structured Outputs (`strict: true`) require every key in `properties` to appear in `required`. Optional application fields must use nullable JSON Schema types and be normalized after parsing.

## Provider integration

`createAnswerEngine({ textProvider, maxOutputTokens })` uses `createTextModelProvider` / an injected `TextModelProvider`. The answer engine never constructs an OpenAI client itself.

## Orchestration

`createConversationAssistanceService` composes:

1. `QuestionDetectionService` (evaluating)
2. `AnswerEngine` (generating, with M18 humanization in instructions)

Status phases `evaluating` → `generating` → `completed` | `skipped` | `error` (and `awaiting_continuation` for incomplete turns) are emitted on the existing assistance realtime protocol. Suggestion payloads may include `questionId` and `sourceQuestionText` for UI association.

## Adaptive answer depth (M17)

Without a second classification model call, the answer engine classifies depth from the full question text (and M15 trigger metadata) into `simple` | `explanatory` | `complex`:

| Tier        | Behavior                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| simple      | Direct, brief answers; small output-token budget within the configured ceiling                                |
| explanatory | Mechanism + practical steps/example when useful                                                               |
| complex     | Cover substantive parts, mechanisms, trade-offs, failure/retry/edge cases; may use the full configured budget |

Response style (`concise` / `balanced` / `detailed`) still guides delivery. Concise does **not** authorize omitting essential parts of a complex multi-part question. Default `ASSISTANCE_MAX_OUTPUT_TOKENS=900` and answer char ceiling 4000 leave headroom for architecture answers while preserving first-token streaming.

## Bounds and lifecycle

- Question text, context segments, and answer length are capped. Current-turn text is prioritized over older context; over-limit current questions raise `ASSISTANCE_QUESTION_TOO_LONG` instead of silent prefix truncation.
- Provider `incomplete` generations are rejected — streamed partial text is never marked as a completed validated answer.
- Existing assistance concurrency, cooldown, debounce, continuation, and rate limits apply.
- Stale results are discarded after stream cleanup, newer generation sequence, or sign-out.
- No transcript/answer persistence (Postgres/Redis/files/logs).

## Language

Preserves language hints from M14/M15 when available. Does not invent language metadata or implement M32/M33 translation workflows.

## Personal facts

Does not invent employment history, degrees, skills, or personal experience. Uses bracketed placeholders and `requiresPersonalization` when needed. Profile intelligence is deferred to M19.

## Testing

- Unit: `packages/ai` answer, humanization, detection, orchestration tests
- Protocol: `packages/realtime` assistance suggestion payload with question association
- API: existing assistance integration tests
- Desktop: answer panel rendering

Live microphone → answer verification requires `OPENAI_API_KEY`, running API, and the desktop app. Mocked unit tests do not prove live provider success.

## Out of scope (later milestones)

User profile intelligence (M19), specialized interview/coding modes (M20–M24), conversation history (M30–M31), full multilingual engine (M32–M33).
