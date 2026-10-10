# AI provider abstraction (M16)

Provider-neutral text-model integration in `@project/ai`, so application features depend on stable internal contracts instead of OpenAI SDK types, response shapes, or error objects.

This milestone is an architecture boundary. It does **not** add new answer-generation UX, question-detection algorithms, or conversation-history persistence.

## Package boundaries

```text
apps/api (wiring + auth)
  ↓
@project/ai
  ├── provider/          # TextModelProvider contracts, registry, OpenAI adapter, errors
  ├── assistance/        # M15 feature service (consumes TextModelProvider)
  └── transcription/     # M14 realtime audio (separate capability)
  ↓
OpenAI SDK / WebSocket (server-only)
```

- Credentials and provider selection are server-only (`packages/config` + API process).
- Desktop, renderer, preload, `@project/ui`, and browser apps never import privileged clients or keys.
- `@project/ai` must not depend on Electron, React, Fastify app source, or UI packages.

## Supported text provider

| Identifier | Status      |
| ---------- | ----------- |
| `openai`   | Implemented |

Only `openai` is registered. Setting an unsupported `AI_TEXT_PROVIDER` fails at config load — there is no silent fallback to another provider or model.

Realtime transcription uses a separate provider id (`openai-realtime`) and is **not** routed through the text-generation interface.

## Contracts

### `TextModelProvider`

- `generate(request: TextGenerationRequest): Promise<TextGenerationResponse>`
- Optional `generateStream(request, handlers?)` for incremental text: adapters emit provider-neutral `onDelta` string chunks; structured `json_schema` answers may surface progressive `answerText` extraction. Non-streaming `generate` remains required for all providers.
- Request keeps **instructions** and **input** separate, supports optional structured `json_schema` output, `maxOutputTokens`, timeout, abort signal, and a safe `operationId`.
- Response returns validated text (or JSON text for structured calls), provider id, resolved model, completion status, and optional usage / provider request id.
- SDK response objects and provider exception types do not leave the adapter.

### Structured outputs

Adapters map `outputFormat: { type: 'json_schema', ... }` to the installed OpenAI Responses API schema format. Feature modules keep their own Zod schemas (for example assistance) and **re-validate** every result even when the provider claims schema-constrained output.

### Errors

Normalized categories (`AiProviderFailureCategory`):

`missing_configuration`, `authentication_failed`, `unsupported_model`, `invalid_request`, `invalid_response`, `rate_limited`, `quota_exceeded`, `timeout`, `network_error`, `provider_unavailable`, `cancelled`, `unknown_provider_error`

Feature layers map these to existing safe client codes (for example `ASSISTANCE_*`). Raw provider bodies, headers, keys, prompts, transcripts, and generated text are never returned to clients or written to logs.

## Registry / factory

Use `createTextModelProvider({ provider, apiKey, model, requestTimeoutMs })` as the single construction path for text providers. Feature modules should not initialize OpenAI clients themselves.

API wiring (assistance) uses:

1. `loadAssistanceConfig()` → `textProvider`, `openaiApiKey`, `OPENAI_MODEL`, timeouts
2. `createTextModelProvider(...)`
3. `createConversationAssistanceService({ textProvider, maxOutputTokens })`

## Configuration

| Variable              | Purpose                                  | Default               |
| --------------------- | ---------------------------------------- | --------------------- |
| `AI_TEXT_PROVIDER`    | Text provider id                         | `openai`              |
| `OPENAI_API_KEY`      | Server-only credential (shared with M14) | (required live)       |
| `OPENAI_MODEL`        | Text-generation model                    | `gpt-4.1-nano`        |
| `TRANSCRIPTION_MODEL` | Realtime transcription model (separate)  | `gpt-live-transcribe` |

Do not use `TRANSCRIPTION_MODEL` for ordinary text generation.

## Transcription compatibility

M14 `LiveTranscriptionProvider` / OpenAI Realtime WebSocket adapter is unchanged. Microphone audio is never sent through `TextModelProvider`.

## Adding another approved provider (future milestone)

1. Extend `TextProviderId` / `TEXT_PROVIDER_IDS` and config validation.
2. Implement `TextModelProvider` in a provider-owned module (no SDK leakage).
3. Register it in `createTextModelProvider`.
4. Add contract + adapter tests; keep credentials server-only.
5. Do not load providers dynamically from untrusted names.

## Testing

- Unit: `packages/ai` provider contract, OpenAI adapter (mocked SDK), registry, assistance regression
- Config: `packages/config` `AI_TEXT_PROVIDER` validation
- API: existing assistance + transcription integration tests

Do not treat mocked unit tests as proof of a live upstream provider call.

## Limitations

- Only one commercial text provider is integrated (`openai`).
- No plugin marketplace, agent framework, tools, or multi-provider routing UI.
- No persistent AI request/response logging or conversation history (M30–M31).
