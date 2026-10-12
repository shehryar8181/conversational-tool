# Conversation History (M31)

Durable, user-owned archive of finalized conversation turns. Complements M30 active session state.

## Scope

M31 provides:

- Postgres tables `conversation_sessions` and `conversation_turns`
- Authenticated list / search / detail / soft-delete APIs
- Desktop History panel (read-only)
- Automatic persistence of completed assistance and screen-vision text exchanges

M31 does **not** provide:

- Screenshot, audio, or multimodal payload storage
- AI title generation or summarization
- Account-wide deletion / retention policy (M50)
- Multilingual tooling (M32+)
- Automatic resume of historical sessions as active conversations

## Persistence model

| Concept | Storage |
| ------- | ------- |
| Active M30 session | Desktop in-memory (`conversationSessionId`, `sessionGeneration`) |
| Historical session | `conversation_sessions.id` = desktop `conversationSessionId` |
| Historical turn | `conversation_turns` keyed by `(session_id, request_id)` for idempotency |

Writes happen from the desktop after a finalized answer (fire-and-forget). Partial transcripts and streaming chunks are never written.

## Active session isolation

Opening History does not create, end, or resume an active session. New Session / End Session only mark the prior historical row as ended when applicable; they do not delete history.
