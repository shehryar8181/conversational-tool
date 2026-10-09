# Live microphone transcription (M14)

Authenticated desktop microphone capture → M13 realtime WebSocket → server-side OpenAI Realtime transcription → live transcript UI.

## Flow

1. User signs in (M12). Realtime connects (M13). Microphone stays off.
2. User reads the disclosure and clicks **Start listening**.
3. Desktop main process sends `transcription.start` on the authenticated socket.
4. API verifies the session, opens a provider transcription session, replies `transcription.ready`.
5. Renderer enables the microphone permission gate, captures mono audio, resamples to **PCM16 / 24 kHz / mono**, and sends ordered `audio.chunk` messages.
6. Provider partial/final events are normalized to `transcript.partial` / `transcript.final`.
7. **Stop listening**, sign-out, session invalidation, or shutdown stops capture and tears down the provider stream.

## Protocol (additive on version 1)

Client → server: `transcription.start`, `audio.chunk`, `transcription.stop`  
Server → client: `transcription.ready`, `transcript.partial`, `transcript.final`, `transcription.stopped`, `transcription.error`

Canonical schemas live in `@project/realtime`. Binary frames remain rejected.

## Provider

- Package: `@project/ai` (`OpenAiRealtimeTranscriptionProvider`)
- URL: `wss://api.openai.com/v1/realtime?intent=transcription` (no `model` query param)
- Session: `session.update` with `session.type: "transcription"`
- Default model: `gpt-4o-mini-transcribe` with server VAD when supported
- Credentials: `OPENAI_API_KEY` (server-only)
- Language: optional hint on `transcription.start`; omit for automatic detection when the provider supports it. `gpt-transcribe` can return detected `languages` on finals; `gpt-live-transcribe` uses `languages` hints and does not return detected-language predictions.

## Desktop security

- Default-deny Electron permissions; `media`/`microphone` allowed only while the explicit capture gate is open and only for the trusted primary renderer.
- WebSocket + cookies stay in the main process (M12/M13 boundary).
- No provider keys, cookies, or raw audio in renderer persistent storage.

## Retention

- This application does **not** persist raw audio or transcripts (no DB/Redis/files/logs of content).
- External provider retention follows the configured OpenAI account policies — do not claim zero provider retention unless verified for your configuration.

## Limits

See `.env.example` `TRANSCRIPTION_*` and raised `REALTIME_MAX_MESSAGE_BYTES` / message rate defaults sized for ~100 ms PCM chunks.

## Tests

- Protocol / PCM: `packages/realtime`
- Provider fake: `packages/ai`
- Config: `packages/config`
- Registry + API integration (fake provider): `apps/api`
- Desktop UI: `apps/desktop`

Live OpenAI smoke requires `OPENAI_API_KEY` and interactive microphone access; it is not claimed passed unless executed.

## Out of scope

System audio, screen capture, AI answers, translation, transcript history persistence, billing.
