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
- Default model: `gpt-live-transcribe` (`turn_detection: null`; client-side speech-end commit; `transcription.delay: low`)
- GA Realtime WebSocket only — do not send the retired `OpenAI-Beta: realtime=v1` header
- Credentials: `OPENAI_API_KEY` (server-only, root `.env` / API process env)
- Language: optional hint on `transcription.start`; omit for automatic detection when the provider supports it. `gpt-transcribe` can return detected `languages` on finals; `gpt-live-transcribe` uses `languages` hints and does not return detected-language predictions.

## Capture notes

- Renderer resumes `AudioContext` (Electron often starts suspended) and mute-connects the AudioWorklet into the destination graph so processors actually run.
- Worklet asset: `pcm16-worklet.js` (Vite `public/` / packaged renderer root). CSP allows `worker-src` for worklet modules.
- `gpt-live-transcribe` requires client-side turn finalization via `input_audio_buffer.commit` (silence heuristic and/or Stop listening). Closing the provider socket alone is not treated as an implicit commit.
- Commit only when the provider buffer still has uncommitted audio. Committing an empty buffer is treated as a benign lifecycle case (stop without speech / already committed), not a credentials failure.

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

## Audio sources (desktop Settings)

| Source               | Support                                                                                                                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Microphone           | Supported. Device picker enumerates `audioinput` devices. Capture starts only on Start Listening.                                                                                                                                  |
| System audio         | Supported on Windows via Electron display-media loopback (`audio: 'loopback'`). Any video track required by the API is stopped immediately and never uploaded.                                                                     |
| Specific application | **Not claimed.** Electron window sources can be listed, but isolated external-process audio is unavailable through current Electron APIs. The UI disables this option with an explanation rather than mislabeling system loopback. |

Default commit silence: `TRANSCRIPTION_COMMIT_SILENCE_MS=1000` (tune 900–1200 ms). Partial revisions replace the provisional preview for the same `segmentId` (replacement-style revisions, not append-every-revision). Finals upsert by `segmentId` and collapse near-duplicate/extended revisions in the desktop UI. The Assistant transcription panel joins **current logical-turn** finals plus the live partial and scrolls when the box is full — it must not drop the beginning of an ongoing utterance. Speech-end commit is a **candidate turn boundary**; M15 completeness and the pending logical-turn buffer decide whether to answer or await continuation across multiple provider finals.

### Speaker / opposite-side attribution

Capture is **one selected stream at a time** (microphone XOR system loopback). Protocol transcript events have no speaker or channel fields. The UI therefore labels turns as “Captured audio” / the selected source name and **does not** invent interviewer/candidate or You/Other-side roles. Opposite-side preview replacement based on speaker identity is not available without dual capture and/or provider diarization (out of scope). The active provisional preview still replaces in place as partials update within the selected stream.

### Critical latency fix (speech-end commit)

**Root cause:** continuous silent PCM chunks kept resetting a trailing-silence `setTimeout`, so `input_audio_buffer.commit` never fired until Stop Listening. That deferred final transcripts, M15 detection, and M17 answers for minutes.

**Fix:** adaptive energy VAD (`client-speech-end.ts`) evaluates speech/silence on each chunk with hysteresis and a monotonic `lastSpeechAt` timestamp. Silent frames no longer postpone commit indefinitely; speech resuming before the silence threshold cancels the end-candidate. Session config sets `transcription.delay: low` for `gpt-live-transcribe`.

## Latency diagnostics (content-free)

Provider session diagnostics expose `msToFirstAppend` / `msToFirstPartial` / `msToFirstFinal`, plus `lastCommitReason` / `msSinceSpeechEndAtCommit`. The API logs `transcription-latency-stage` for `speech_end_commit`, first partial, and first final. Desktop DEV consoles emit `[desktop-transcription] latency` stages. Never log PCM, base64 audio, or transcript text.

| Stage                      | Expected local behavior after fix                          |
| -------------------------- | ---------------------------------------------------------- |
| Speech-end → commit        | ≈ `TRANSCRIPTION_COMMIT_SILENCE_MS` (default 1000 ms)      |
| Final → detection dispatch | debounce default 50 ms + scheduling                        |
| Answer TTFT                | provider-bound; streamed via `assistance.suggestion_delta` |

## Out of scope

Automatic translation workflows, transcript history persistence, billing, screenshot/video pipelines. Reply suggestions build on finalized transcripts — see `conversation-assistance.md` (M15).
