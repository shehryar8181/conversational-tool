# Meeting Mode (M34)

Collaborative meeting assistance: concise, context-aware replies and on-demand notes using the existing M14–M33 pipeline. Does **not** implement Client/Business Conversation Mode (M35), conferencing, TTS, or external task systems.

## Mode contract

| Identifier | Label (Settings) | Default for existing users |
| ---------- | ---------------- | -------------------------- |
| `meeting`  | Meeting          | No — preferences stay as saved; default remains `general` |

Canonical list: `ASSISTANCE_CONVERSATION_MODES` in `@project/realtime`. Selecting Meeting Mode does not create a new session, start the microphone, or overwrite language preferences.

## Pipeline

```text
Complete logical question / explicit notes instruction
  → M15 detection (meeting-mode automatic eligibility is conservative)
  → M34 meeting policy when mode=meeting
  → M19 profile facts only when permitted and relevant
  → M17 AnswerEngine + M18 humanization (single M16 provider call)
  → desktop answer panel
```

Explicit **Summarize meeting** / **Action items** buttons send a manual `assistance.request` with an `instruction` payload. That instruction becomes the question text; finalized transcript segments remain context. No continuous summarization worker.

## Policy (summary)

- Collaborative discussion replies — not interview STAR, coding, or debugging templates.
- Concise for live use; structured only when notes are requested.
- Never invent speakers, decisions, owners, deadlines, or personal progress.
- Distinguish proposals from confirmed decisions; disclose incomplete context.
- M32/M33 language rules unchanged; translation does not auto-start with Meeting Mode.

## Orchestration notes

- Automatic answers still require high-confidence complete turns; meeting detection input adds conservative relevance guidance.
- Language Barrier Assistance remains independently toggled (M33).
- Screen capture/monitoring (M25–M29) never auto-submit because Meeting Mode is active.
