# Debugging Mode (M24)

Dedicated conversation mode for evidence-based diagnosis of unexpected software behavior: symptoms vs root causes, stack-trace/log interpretation, minimal targeted fixes, and focused verification — without inventing execution results or personal incident history.

## Purpose

When Settings → Conversation mode is **Debugging** (`debugging`), eligible diagnostic questions receive focused debugging guidance inside the existing M17 answer request. Coding Mode (M23) remains for greenfield algorithm solutions. Screen/vision debugging remains M25–M29.

## Mode contract

| Identifier  | Label (Settings) | Default for existing users                                |
| ----------- | ---------------- | --------------------------------------------------------- |
| `debugging` | Debugging        | No — preferences stay as saved; default remains `general` |

Canonical list: `ASSISTANCE_CONVERSATION_MODES` in `@project/realtime`. Validated on the server with the same assistance configure/request path as other modes.

## Pipeline

```text
Complete logical question (M14/M15)
  → M15 detection / eligibility (unchanged thresholds)
  → M24 debugging policy when mode=debugging and question is diagnostic
  → M19 relevant profile facts (only if personalization enabled)
  → M17 AnswerEngine + M18 humanization (single M16 provider call)
  → validated stream → desktop answer panel (plain text)
```

No second LLM call for critique, rewrite, or ranking. No compiler, debugger, terminal, or code execution. Deterministic helpers in `debugging-interview-policy.ts` recognize debugging prompts and shapes.

## Diagnostic policy (summary)

- Establish expected vs actual behavior and what evidence is present.
- Separate facts from hypotheses; never fabricate logs, frames, line numbers, or run results.
- Lead with the strongest supported root cause; use natural-language confidence.
- Prefer a minimal targeted fix that addresses the cause, not symptom-suppression or disabling security/validation.
- Suggest focused verification (regression test / assertion / observation) and label it as proposed, not executed.
- Adapt structure (cause → evidence → fix → why → verification); do not force a long template on narrow asks.
- Non-debugging questions in this mode are answered normally without inventing a bug.

## Distinction from Coding Mode

| Coding (M23)                      | Debugging (M24)                                     |
| --------------------------------- | --------------------------------------------------- |
| Solves a programming problem      | Starts from unexpected behavior / a reported defect |
| Produces an implementation        | Proposes a minimal correction + verification        |
| Emphasizes algorithm & complexity | Emphasizes evidence, root cause, and targeted fix   |

## Rendering

The desktop answer panel is **plain text**. Fenced code snippets for proposed fixes preserve whitespace. No interactive patch UI, IDE, or execution.

## Tests

```bash
pnpm --filter @project/ai test -- debugging-interview-policy
pnpm --filter @project/ai test -- coding-interview-policy system-design-policy technical-interview-policy behavioral-interview-policy
pnpm --filter @project/ai test -- openai-assistance
pnpm --filter desktop test -- settings-panel
```

Full suite: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`.

Live OpenAI quality checks require API credits and are not part of default CI.

## Limitations

- Deterministic recognition supplements M15; it does not replace detection eligibility.
- No vision, IDE monitoring, or automatic environment access (M26–M29). Local screen snapshots are M25 only.
- Live provider answer quality may be unverified when OpenAI credits are exhausted.
