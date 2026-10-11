# Behavioral Interview Mode (M20)

Dedicated conversation mode that helps candidates answer behavioral interview questions with natural, STAR-oriented replies grounded in user-supplied facts — without inventing personal experience.

## Purpose

When Settings → Conversation mode is **Behavioral interview** (`behavioral_interview`), eligible questions that ask for a past personal example receive flexible Situation → Task → Action → Result guidance inside the existing M17 answer request. Ordinary factual questions keep normal answer behavior even while this mode is selected.

## Mode contract

| Identifier             | Label (Settings)     | Default for existing users                                |
| ---------------------- | -------------------- | --------------------------------------------------------- |
| `behavioral_interview` | Behavioral interview | No — preferences stay as saved; default remains `general` |

Canonical list: `ASSISTANCE_CONVERSATION_MODES` in `@project/realtime`. Validated on the server with the same assistance configure/request path as other modes. Mode is independent of response style, reply language, automatic-answer preference, and profile personalization.

Do **not** confuse with `interview` (general interview tone), `technical_interview` (M21), or future M22–M24 specialized modes.

## Pipeline

```text
Complete logical question (M14/M15)
  → M15 detection / eligibility (unchanged thresholds)
  → M20 behavioral policy when mode=behavioral_interview and question is behavioral
  → M19 relevant profile facts (only if personalization enabled)
  → M17 AnswerEngine + M18 humanization (single M16 provider call)
  → validated stream → desktop answer panel
```

There is no second LLM classification or STAR rewrite pass. Deterministic helpers in `behavioral-interview-policy.ts` recognize behavioral prompts and categories from the question text already supplied by M15.

## STAR-oriented policy

- Applied when the question asks for a personal past example **and** mode is `behavioral_interview`.
- Prefer natural first-person speech over four forced headings.
- Emphasize the user’s actions when known; include results/lessons only when supported.
- Never invent employers, metrics, conflicts, outcomes, or leadership claims from a skills list alone.
- If usable experience facts are missing: honest STAR template with bracketed placeholders and `requiresPersonalization=true`.

Simple factual questions in this mode get an explicit “do not force STAR” note and keep existing depth/style behavior.

## M19 personalization

Profile context is still selected server-side for the authenticated owner only. Behavioral questions additionally pull background / projects / achievements when personalization is on. Skills-only context is treated as insufficient for a truthful first-person story.

## Response style and language

Existing Settings choices remain authoritative. Concise keeps the essential example; balanced/detailed may add context and reflection when facts support it. Reply language follows the established “Same as conversation” / preset behavior (M32 not implemented).

## Privacy and data handling

- No new persistence of transcripts, answers, or behavioral history.
- No cross-session memory or automatic profile updates from answers.
- Logging remains content-free for questions, profiles, and answers.
- Provider keys stay server-side; renderer cannot choose models or system instructions.

## Tests

Provider-free (deterministic mocks):

```bash
pnpm --filter @project/ai test -- behavioral-interview-policy
pnpm --filter @project/ai test -- openai-assistance
pnpm --filter desktop test -- settings-panel
```

Full suite: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`.

Live OpenAI behavioral quality checks require API credits and are not part of the default CI suite.

## Limitations

- Lightweight deterministic recognition supplements M15; it does not replace detection eligibility.
- Categories are answer-policy hints, not claims about the user.
- No resume parsing, external research, or profile enrichment (M36).
- Technical / system-design / coding / debugging modes are M21–M24.
- Live provider answer quality may be unverified when OpenAI credits are exhausted.
