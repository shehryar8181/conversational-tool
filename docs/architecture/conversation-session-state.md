# Session / Conversation State (M30)

Active conversation-session lifecycle for the desktop Interview AI Assistant.

## Scope

M30 provides:

- A distinct **conversation session** identity (not auth, device, or WebSocket connection)
- Explicit **New session** reset that clears transcript, answers, listening stream, monitoring, and capture
- Session **generation** tokens so late transcription, answer, and vision results cannot contaminate a newer session
- Coherent turn association within the active session
- In-memory ownership only — no conversation-history archive (M31)

M30 does **not** provide:

- Searchable / browsable past conversations (see M31 `conversation-history.md`)
- Automatic new sessions on mode change, reconnect, capture, or partial transcript
- Screenshot persistence or new media storage

Finalized answers may be persisted by M31 using the same `conversationSessionId`; that archive is separate from active runtime state.

## Ownership model

| Identity | Owner | Purpose |
| -------- | ----- | ------- |
| Auth `sessionId` | API / auth package | Account authentication |
| Realtime `connectionId` | Realtime transport | WebSocket connection |
| Transcription `streamId` | Transcription + API assistance buffer | One listen period |
| **Conversation `conversationSessionId`** | Desktop conversation-session hook | One interview / assistant session |
| Assistance `requestId` | Assistance turn | One generation request |

Canonical owner of conversation-session lifecycle: `useDesktopConversationSession` in the desktop renderer. The API continues to scope assistance context to `streamId`; starting a new session stops listening so server context is cleared.

## Lifecycle

| Action | Behavior |
| ------ | -------- |
| Start / New session | New UUID + generation; stop listen; clear transcript/answers; stop M26; clear M25 capture; re-bind stale guards |
| End session (sign-out) | Cleanup + mark ended |
| Mode change | Does **not** create a new session |
| Transport reconnect | Does **not** create a new session |
| Capture replace | Does **not** create a new session |

## Stale-operation protection

- Assistance protocol updates are gated by a context epoch + session generation after reset.
- Screen vision/coding/debugging results carry the session generation captured at request start.
- Stopping the transcription stream clears server `AssistanceContextRegistry` for that stream.

## UI

- Status badge: session phase (`Session active`, `Starting new session…`, …)
- **New session** control on the conversation panel
- **Clear** remains a lighter panel clear (transcript + answers + stop monitoring) without allocating a new session identity

## Testing

```powershell
pnpm --filter @project/desktop test -- conversation-session conversation-panel
```

No live AI provider calls are required for lifecycle validation.
