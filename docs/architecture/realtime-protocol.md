# Realtime protocol (M13)

Authenticated, versioned WebSocket transport between the Electron desktop app and the Fastify API.

## Endpoint

- Path: `/api/v1/realtime`
- Transport: WebSocket (`ws://` in local development, `wss://` required in packaged/production builds)
- Shared package: `@project/realtime`

## Authentication

- Connections must present the Better Auth session cookie established by M6/M12.
- The desktop main process opens the socket using cookies from Electron partition `persist:desktop-auth` and sends `Origin: DESKTOP_AUTH_ORIGIN` (default `http://localhost:5173` in development).
- The API validates Origin against `AUTH_TRUSTED_ORIGINS` and verifies the session with `getAuthSession` (account eligibility included).
- Missing Origin, `null`, `file://`, and untrusted origins are rejected.
- No connection tickets and no credentials in the WebSocket URL.

## Envelope

Every application message is JSON text with:

| Field             | Meaning                                     |
| ----------------- | ------------------------------------------- |
| `protocolVersion` | Integer; currently `1` only                 |
| `messageId`       | UUID for the message                        |
| `type`            | Discriminated message type                  |
| `timestamp`       | ISO-8601 datetime with offset (e.g. `...Z`) |
| `payload`         | Type-specific object (strict / no extras)   |

Binary frames are rejected in M13.

## Message types

Client → server:

- `connection.ping` — application heartbeat
- `connection.close` — graceful client close request

Server → client:

- `connection.ready` — auth succeeded; includes `connectionId` + negotiated `protocolVersion`
- `connection.pong` — heartbeat acknowledgement (`replyToMessageId`)
- `connection.error` — safe typed error (`code`, `message`, `recoverable`)

Unsupported versions and unknown types are rejected. Incompatible future changes must bump `protocolVersion`.

## Lifecycle

1. Desktop remains disconnected while auth is initializing or signed out.
2. After a valid authenticated session, the main-process client connects.
3. Server authenticates, registers the connection, and sends `connection.ready`.
4. Client sends `connection.ping` on an interval; server replies with correlated `connection.pong`.
5. Stale connections (no activity within heartbeat timeout) are closed.
6. Session rows are rechecked periodically; confirmed invalid/revoked sessions close the socket. Temporary DB outages do **not** mass-invalidate sessions.
7. Sign-out / shutdown stops reconnect and closes the socket.

## Limits (defaults)

Configured via `@project/config` / `loadRealtimeConfig()`:

- Heartbeat interval `15000` ms, timeout `45000` ms
- Max connections per user `5`, global `1000`
- Max message size `24576` bytes (sized for ~100 ms PCM16 audio chunks in M14)
- Message rate window / max messages (raised for audio chunk cadence)
- Max protocol violations before forced close
- Desktop reconnect: exponential backoff with jitter, capped attempts

## Desktop UI

The authenticated shell shows a compact realtime status badge (Connecting / Connected / Reconnecting / Disconnected / Error). Live transcription UI is separate (see `docs/architecture/live-transcription.md`).

## M14 extensions

Additive protocol v1 message types for microphone transcription are documented in `docs/architecture/live-transcription.md`.

## Out of scope (still)

Screen capture, persistent conversation sessions, Redis pub/sub presence, and cross-user messaging. Conversation assistance suggestions are covered in `conversation-assistance.md` (M15).
