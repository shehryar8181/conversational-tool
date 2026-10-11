# Technical Interview Mode (M21)

Dedicated conversation mode for conceptual, factual, and experience-independent technical interview answers — accurate, speakable, and appropriately deep — without inventing personal history or starting coding/system-design workflows.

## Purpose

When Settings → Conversation mode is **Technical interview** (`technical_interview`), eligible technical questions receive focused mechanism/trade-off guidance inside the existing M17 answer request. Behavioral STAR storytelling remains M20-only. Full system-design is M22; coding-solution and debugging workflows remain M23–M24.

## Mode contract

| Identifier            | Label (Settings)    | Default for existing users                                |
| --------------------- | ------------------- | --------------------------------------------------------- |
| `technical_interview` | Technical interview | No — preferences stay as saved; default remains `general` |

Canonical list: `ASSISTANCE_CONVERSATION_MODES` in `@project/realtime`. Validated on the server with the same assistance configure/request path as other modes. Independent of response style, reply language, automatic-answer preference, and profile personalization.

## Pipeline

```text
Complete logical question (M14/M15)
  → M15 detection / eligibility (unchanged thresholds)
  → M21 technical policy when mode=technical_interview and question is technical
  → M19 relevant profile facts (only if personalization enabled)
  → M17 AnswerEngine + M18 humanization (single M16 provider call)
  → validated stream → desktop answer panel
```

No second LLM classification or rewrite pass. Deterministic helpers in `technical-interview-policy.ts` recognize technical prompts and calibrate depth from authorized profile role lines when present.

## Technical answer policy

- Lead with a direct answer; then explain mechanisms, relationships, and material trade-offs.
- Comparisons must cover both sides; multi-part questions must address each substantive clause.
- Scale depth with question complexity, response style, and optional seniority cues from M19 (junior/mid/senior/staff) — never invent proficiency.
- Use one small illustrative example or short pseudocode only when it clarifies; do not become M23 coding mode or M22 system-design mode.
- Never invent APIs, benchmarks, guarantees, or personal production experience.
- Pure behavioral prompts in this mode do not receive STAR stories; stay conceptual or use authorized profile facts / placeholders only.

## M19 personalization

Profile context remains server-side, owner-scoped, and opt-in. Technical mode may use role/summary lines only for level calibration and must not inject profile content when personalization is disabled.

## Privacy and data handling

Same M14–M20 boundaries: no new transcript/answer persistence, no cross-session memory, content-free logging, server-side keys only.

## Tests

Provider-free (deterministic mocks):

```bash
pnpm --filter @project/ai test -- technical-interview-policy
pnpm --filter @project/ai test -- behavioral-interview-policy
pnpm --filter @project/ai test -- openai-assistance
pnpm --filter desktop test -- settings-panel
```

Full suite: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`.

Live OpenAI quality checks require API credits and are not part of default CI.

## Limitations

- Lightweight deterministic recognition supplements M15; it does not replace detection eligibility.
- Seniority calibration is a hint from user-supplied role text, not a claim about ability.
- M22 system design (separate mode), M23 coding, and M24 debugging workflows are out of scope for this mode’s policy.
- Live provider answer quality may be unverified when OpenAI credits are exhausted.
