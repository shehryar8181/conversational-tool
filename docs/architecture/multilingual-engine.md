# Multilingual Engine (M32)

Foundational language-aware behavior across transcription preferences, response-language selection, and answer generation. Complements M30/M31 without implementing M33 language-barrier assistance.

## Concepts

| Concept | Meaning |
| ------- | ------- |
| Input / transcription language | Preference for STT (`auto` or a concrete tag). Sent as `languageHint` on listen start when concrete. |
| Output / reply language | Preference for answers (`same` or a concrete tag/label). Sent via `assistance.configure`. |
| Explicit per-turn instruction | e.g. “answer in English” — overrides reply preference for that turn only; does **not** change saved settings. |
| Detected input language | Optional metadata from transcription / detection — used as a hint when reply language is `same`. |

## Precedence

1. Explicit instruction in the current question text  
2. Saved reply-language preference (when not `same`)  
3. Detected input language (with `same`)  
4. Default natural language of the question  

## Provider notes

- Speech: OpenAI Realtime (`gpt-live-transcribe`). Automatic detection is used when no hint is sent; detected language metadata may be sparse on some models.
- Answers: language is instructed inside the existing M17 generation call — no separate translation or classification provider call.
- M32 does **not** continuously translate conversations, add bilingual subtitles, TTS, or interpreter UI. Those belong to M33 — see `language-barrier-assistance.md`.

## Shared helpers

`@project/realtime` (`language.ts`): tag validation, STT hint mapping, RTL primary-tag check, explicit-instruction extraction, `resolveResponseLanguagePolicy`.
