# System Design Mode (M22)

Dedicated conversation mode for system-design interview answers: coherent architecture reasoning, requirements and assumptions, capacity estimates when material, data flows, scaling, reliability, security proportionate to the problem, and explicit trade-offs.

## Purpose

When Settings → Conversation mode is **System design** (`system_design`), eligible architecture/design questions receive focused system-design guidance inside the existing M17 answer request. Behavioral STAR (M20) and conceptual technical explanations (M21) remain separate. Coding is M23; debugging and screen/vision workflows remain M24+.

## Mode contract

| Identifier      | Label (Settings) | Default for existing users                                |
| --------------- | ---------------- | --------------------------------------------------------- |
| `system_design` | System design    | No — preferences stay as saved; default remains `general` |

Canonical list: `ASSISTANCE_CONVERSATION_MODES` in `@project/realtime`. Validated on the server with the same assistance configure/request path as other modes.

## Pipeline

```text
Complete logical question (M14/M15)
  → M15 detection / eligibility (unchanged thresholds)
  → M22 system-design policy when mode=system_design and question is a design prompt
  → M19 relevant profile facts (only if personalization enabled)
  → M17 AnswerEngine + M18 humanization (single M16 provider call)
  → validated stream → desktop answer panel (plain text)
```

No second LLM call for planning, estimation, diagrams, or rewrite. Deterministic helpers in `system-design-policy.ts` recognize design prompts and shapes.

## Reasoning policy (summary)

- Clarify scope; separate requirements from assumptions.
- Connected high-level design justified by requirements (not every possible component).
- Important request/data flows, sync vs async, durability/ack semantics when material.
- Data model and APIs at interview depth; scale/bottlenecks; reliability/failure; proportionate security.
- Explicit trade-offs; transparent capacity math when needed (assumptions, units, average vs peak).
- Flexible structure — adapt to comparison, capacity-only, improvement, or focused-component prompts.
- Never invent traffic, benchmarks, SLAs, or the user’s personal production experience.

## Architecture representation

The desktop answer panel renders **plain text** (`whitespace-pre-wrap`). There is no Mermaid/HTML diagram renderer. When a sketch helps, the policy asks for a short **ASCII** component/flow block that matches the prose. No interactive diagram editor or external diagram service.

## Depth and style

Design prompts bump answer depth to `complex` for token budget. Response style still controls wording density; essential architecture must not be dropped for brevity.

## M19 personalization

Opt-in, owner-scoped, server-loaded. Role lines may calibrate junior/mid/senior/staff depth only. Disabled personalization injects no profile content.

## Tests

```bash
pnpm --filter @project/ai test -- system-design-policy
pnpm --filter @project/ai test -- technical-interview-policy behavioral-interview-policy
pnpm --filter @project/ai test -- openai-assistance
pnpm --filter desktop test -- settings-panel
```

Full suite: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`.

Live OpenAI quality checks require API credits and are not part of default CI.

## Limitations

- Deterministic recognition supplements M15; it does not replace detection eligibility.
- No Mermaid rendering in the floating assistant today.
- M23 coding (separate mode), M24 debugging, and M25+ screen/vision features are out of scope for this mode’s policy.
- Live provider answer quality may be unverified when OpenAI credits are exhausted.
