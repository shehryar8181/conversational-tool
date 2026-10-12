# Client / Business Conversation Mode (M35)

Client-facing professional communication assistance on the existing M14–M34 pipeline. Identifier remains `client_call` for compatibility with the established mode registry. Settings label: **Client / Business**.

Does **not** implement CRM, invoicing, contracts, external messaging, conferencing, or M36 resume/profile intelligence.

## Mode contract

| Identifier    | Label (Settings)   | Default for existing users |
| ------------- | ------------------ | -------------------------- |
| `client_call` | Client / Business  | No — preferences stay as saved; default remains `general` |

Selecting this mode does not start the microphone, create a session, overwrite language preferences, or replace Meeting Mode (`meeting`).

## Pipeline

```text
Complete logical question / explicit client instruction
  → M15 detection (client_call automatic eligibility is conservative)
  → M35 client/business policy when mode=client_call
  → M19 profile facts only when permitted and relevant
  → M17 AnswerEngine + M18 humanization (single M16 provider call)
  → desktop answer panel
```

Explicit **Clarify requirements** / **Follow-up draft** buttons send a manual `assistance.request` with an `instruction` payload (same mechanism as M34 meeting notes).

## Policy (summary)

- Focus on the client’s stated need; clarify proportionately when facts are missing.
- Never invent pricing, discounts, capabilities, metrics, testimonials, deadlines, or commitments.
- Objection handling is respectful and grounded — no deceptive pressure.
- Complaints: acknowledge without unverified admissions or fabricated refunds/fixes.
- Technical explanations for clients stay accurate with material limitations disclosed.
- Suggested wording is a draft — never claimed as said/sent/agreed.

## Compatibility

- M34 Meeting Mode remains separate for collaborative meeting notes/action items.
- M32/M33 language and translation behavior unchanged; no auto-translation merely because this mode is active.
- M25–M29 screen features remain explicit-only.
