# Answer humanization (M18)

Improves naturalness, clarity, and conversational delivery of M17 answers **without** a second model call or a parallel answer engine.

## Pipeline

```text
Finalized transcript
  → M15 question detection
  → M17 AnswerEngine
  → M18 humanization policy (prompt / style guidance)
  → M16 TextModelProvider (single request)
  → validated structured answer
  → existing realtime delivery + desktop answer panel
```

Humanization is a controlled policy inside `packages/ai` (`answer/humanization-policy.ts` + `answer/prompt.ts`). UI components never see prompts or provider SDKs.

## What changes vs what must not

| Improves                                                | Must not change             |
| ------------------------------------------------------- | --------------------------- |
| Direct openings, natural spoken wording                 | Technical conclusions       |
| Less empty filler / stiff templates                     | Numbers, names, identifiers |
| Style-appropriate length                                | Meaning / qualifications    |
| Flexible structure (direct → reason → example → caveat) | Personal-fact safeguards    |

Humanization never invents user experience, employment, education, metrics, or clients. Missing personal facts still use bracketed placeholders and `requiresPersonalization=true`.

## Response styles

Existing Settings options remain the source of truth:

- **concise** — direct answers with minimal unnecessary detail
- **balanced** — natural length with brief explanation when useful
- **detailed** — more depth when it helps; still conversational

Style selection cannot bypass validation, privacy, or personal-fact rules.

## Multilingual behavior

Preserves the existing reply-language setting (`same` / presets). Does not claim new language detection, a translation service, or M32/M33 multilingual engine work. Mixed-language names/terms should be preserved when present in context.

## Latency

Default path: **one** provider generation request (same as M17). No mandatory rewrite pass. Streaming deltas continue through the existing M16/M17 contracts. Do not add artificial delays for “naturalness.”

## Validation and privacy

- Same structured-output schema and answer bounds as M17
- No persistence of prompts, transcripts, or answers
- Content-free diagnostics only

## Testing

- Policy embedding and style guidance: `packages/ai/src/answer/humanization-policy.test.ts`
- Representative mock good/bad answers (filler / template heuristics)
- Single provider-call assertion on the answer engine path
- Existing M15–M17 regression suites remain authoritative for pipeline behavior

Mock heuristics prove policy wiring; they are not a substitute for live provider quality checks.

## Known limitations

- Naturalness depends on the configured text model following instructions.
- Heuristic filler detection is for tests/diagnostics only and is not a rewrite engine.
- No speaker-aware or profile-aware personalization (M19+).
- Specialized interview/coding modes remain later milestones (M20–M24).

## Out of scope

M19 profile intelligence, M20–M24 specialized modes, M30–M31 history, M32–M33 full multilingual engine, new providers, mandatory second LLM calls.
