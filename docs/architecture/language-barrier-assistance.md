# Language Barrier Assistance (M33)

User-controlled cross-language comprehension and reply preparation on top of M32. Does **not** implement Meeting Mode (M34) or Client/Business Conversation Mode (M35).

## Activation

- Settings toggle: **Language Barrier Assistance** (persisted in `desktop.language-barrier.preferences.v1`).
- Does **not** change the saved conversation mode or overwrite M32 transcription/reply language preferences.
- Does **not** auto-enable after an application restart unless the user previously saved `enabled: true`.
- In-panel controls: pause / resume automatic translation, stop assistance, manual “Translate latest”, suggested-reply instruction.

## Language resolution

| Role | Preference | Notes |
| ---- | ---------- | ----- |
| Source / expect to hear | `sourceLanguage` (`auto` or tag) | When `auto`, uses segment language metadata, then M32 `inputLanguage`. |
| Comprehension | `comprehensionLanguage` (concrete) | Target for faithful translation. |
| Reply | `replyLanguage` (concrete) | Target for user-initiated suggested replies only. |

Language tags reuse M32 validation helpers. Provider-specific identifiers stay inside adapters.

## Translation flow

1. Existing M14 transcription produces finalized segments.
2. When LB is enabled and not paused, each new finalized segment (min length) triggers at most one translate request per `(segmentId, comprehensionLanguage)`.
3. Partial transcript updates are **not** translated by default.
4. Desktop calls `POST /api/v1/me/language-barrier/translate` via main-process IPC (credentials stay in main).
5. `packages/ai` `createTranslationEngine` builds a single provider-neutral translation request (no separate detect/rewrite calls).
6. Results are **transient** on the desktop: original text and translated text are stored separately and never written into the transcript store or M31 history.

## Orchestration with M15/M17

- Translation never creates transcript turns, never feeds question detection, and never auto-triggers answer generation.
- Ordinary automatic answers remain independently controlled by `assistance.automaticEnabled`.
- Suggested replies require an explicit user action and are labeled as generated (not a translation).

## Session / stale guards

- Session reset (M30) clears transient translations and invalidates in-flight results via generation/epoch checks.
- Language-pair changes do not rewrite completed translations; only subsequent requests use the new pair.
- Pause stops scheduling new automatic translations; stop disables the feature.
- Stopping or session end prevents late results from overwriting UI state.

## Out of scope

TTS, microphone injection, auto-send, continuous translation when disabled, meeting diarization, history backfill translation, second speech/translation provider.
