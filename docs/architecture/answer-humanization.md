# Answer humanization (M18)

Improves naturalness, clarity, conversational tone, and spoken readability of M17 answers **without** a second model call, a parallel answer engine, or weakened technical depth.

## Pipeline

```text
Finalized transcript
  → M15 question detection
  → M17 AnswerEngine + complexity-aware depth policy
  → M18 humanization policy (prompt / style / language guidance)
  → M16 TextModelProvider (single request)
  → validated structured answer
  → existing realtime delivery + desktop answer panel
```

Humanization lives in `packages/ai` (`answer/humanization-policy.ts` + `answer/prompt.ts`). UI components never see prompts or provider SDKs.

## What changes vs what must not

| Improves                                                | Must not change                                      |
| ------------------------------------------------------- | ---------------------------------------------------- |
| Direct openings, natural spoken wording                 | Technical conclusions and required mechanisms        |
| Less empty filler / stiff templates / padded closers    | Numbers, names, identifiers, caveats                 |
| Style-appropriate length and readable paragraphs        | Meaning / qualifications / guarantee limits          |
| Flexible structure (direct → mechanisms → limits)       | Personal-fact safeguards                             |
| Natural reply-language wording within existing settings | Invented language detection or M32 translation stack |

Humanization never invents user experience, employment, education, metrics, citations, or clients. Missing personal facts still use bracketed placeholders and `requiresPersonalization=true`.

M17 remains responsible for answer depth and completeness. M18 must not shorten complex architecture answers by removing failure modes or turning qualified statements into absolute guarantees.

## Response styles

Existing Settings options remain the source of truth:

- **concise** — direct answer first; essential detail only; still covers critical correctness constraints on complex questions
- **balanced** — direct answer plus natural explanation; practical detail/example when useful
- **detailed** — enough mechanism and reasoning; trade-offs and failure scenarios when relevant; no irrelevant expansion

Style selection cannot bypass validation, privacy, personal-fact rules, or the M17 complexity budget.

## Multilingual behavior

Preserves the existing reply-language setting (`same` / presets) via `buildLanguageHumanizationGuidance`. Does not claim new language detection, a translation service, or M32/M33 multilingual engine work. Mixed-language names/terms should be preserved when present in context.

## Latency

Default path: **one** provider generation request (same as M17). No mandatory rewrite pass. Streaming deltas continue through the existing M16/M17 contracts. Do not add artificial delays for “naturalness.”

## Validation and privacy

- Same structured-output schema and answer bounds as M17
- Incomplete provider generations remain rejected
- No persistence of prompts, transcripts, or answers
- Content-free diagnostics only

## Testing

```powershell
pnpm --filter @project/ai test -- humanization-policy answer-completeness answer-depth
```

Coverage includes:

- Policy embedding and style/mode/language guidance
- Representative mock good/bad answers (filler, templates, restatement, closers, invented personal history)
- Complex-architecture fixture that stays natural while retaining key correctness themes
- Single provider-call assertion on the answer engine path
- Existing M14–M17 regression suites for transcription, detection, and depth

Mock heuristics prove policy wiring; they are not a substitute for live provider quality checks.

## Known limitations

- Naturalness depends on the configured text model following instructions.
- Heuristic detectors are for tests/diagnostics only and are not a rewrite engine.
- Profile-aware personalization is M19 (opt-in). Behavioral (M20), Technical (M21), System Design (M22), Coding (M23), and Debugging (M24) modes add mode-specific humanization guidance without a second rewrite call.
- Screen/vision specialized modes remain later milestones (M25–M29).
- No text-to-speech output in M18.

## Out of scope

M25–M29 screen/vision modes, M30–M31 history, M32–M33 full multilingual engine, new providers, mandatory second LLM calls, TTS.
