# 0016 — Live microphone transcription over authenticated realtime

## Status

Accepted (M14)

## Context

M13 established an authenticated WebSocket. The product needs live multilingual transcription without exposing provider credentials to Electron or creating a second transport.

## Decision

- Extend protocol version **1** with additive transcription/audio message types in `@project/realtime`.
- Keep the desktop WebSocket in the main process; capture audio in the renderer via `getUserMedia` + AudioWorklet; forward chunks over allowlisted IPC.
- Run OpenAI Realtime transcription only on the API with `OPENAI_API_KEY`.
- Gate Electron microphone permission behind an explicit start-capture flag and trusted WebContents checks.
- Do not persist raw audio or transcripts in this milestone.

## Consequences

- Message size and rate limits were raised to accommodate ~100 ms PCM16 frames.
- Future AI-answer features can consume the same transcript events without changing capture transport.
