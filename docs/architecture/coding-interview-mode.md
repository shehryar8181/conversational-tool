# Coding Mode (M23)

Dedicated conversation mode for coding-interview answers: defensible algorithms, complete readable code, complexity analysis, relevant edge cases, and concise explanations the candidate can speak aloud.

## Purpose

When Settings → Conversation mode is **Coding** (`coding`), eligible algorithm/coding questions receive focused coding guidance inside the existing M17 answer request. Behavioral (M20), Technical (M21), and System Design (M22) remain separate. Debugging is M24; screen/vision assistance remains M25+.

## Mode contract

| Identifier | Label (Settings) | Default for existing users                                |
| ---------- | ---------------- | --------------------------------------------------------- |
| `coding`   | Coding           | No — preferences stay as saved; default remains `general` |

Canonical list: `ASSISTANCE_CONVERSATION_MODES` in `@project/realtime`. Validated on the server with the same assistance configure/request path as other modes.

## Pipeline

```text
Complete logical question (M14/M15)
  → M15 detection / eligibility (unchanged thresholds)
  → M23 coding policy when mode=coding and question is a coding prompt
  → M19 relevant profile facts (only if personalization enabled)
  → M17 AnswerEngine + M18 humanization (single M16 provider call)
  → validated stream → desktop answer panel (plain text; fenced code preserved)
```

No second LLM call for review, execution, or rewrite. Deterministic helpers in `coding-interview-policy.ts` recognize coding prompts, shapes, and language hints.

## Coding policy (summary)

- Understand required behavior, constraints, signatures, and request type (implement / optimize / complexity / explain / code-only / dry-run).
- Choose an established correct algorithm; avoid unjustified brute force and over-clever optimization.
- Emit complete coherent code in the requested language (Python default when unspecified), in a fenced block.
- Keep approach, code, walkthrough, and Big-O consistent; distinguish auxiliary space; never invent execution/benchmark results.
- Non-coding questions in this mode are answered normally without forcing an implementation.

## Rendering

The desktop answer panel is **plain text** (`whitespace-pre-wrap`). Fenced code blocks display with preserved indentation; there is no Mermaid, syntax-highlighting, or code-execution UI. Generated code is never executed.

## Depth and style

Coding prompts bump depth to at least `explanatory` (and `complex` for DP/graph/optimize). Response style still controls wording density.

## M19 personalization

Opt-in, owner-scoped. Role lines may calibrate depth only. Disabled personalization injects no profile content. Skills are not treated as proof of personal project experience.

## Tests

```bash
pnpm --filter @project/ai test -- coding-interview-policy
pnpm --filter @project/ai test -- system-design-policy technical-interview-policy behavioral-interview-policy
pnpm --filter @project/ai test -- openai-assistance
pnpm --filter desktop test -- settings-panel
```

Full suite: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`.

Live OpenAI quality checks require API credits and are not part of default CI.

## Limitations

- Deterministic recognition supplements M15; it does not replace detection eligibility.
- No compiler, sandbox, IDE, or automatic test execution.
- M24 debugging (separate mode) and M25+ screen/vision features are out of scope for this mode’s policy.
- Live provider answer quality may be unverified when OpenAI credits are exhausted.
