# Cue brand identity

**Cue** is the product name for the real-time conversation copilot (previously the placeholder "Conversational Tool").

> The right words, right on cue.

## Positioning and voice

- **Descriptor:** Real-time conversation copilot.
- **Promise:** Calm, confident help in the moment that matters: interviews, meetings, client calls, and conversations across languages.
- **Voice:** Quiet, precise, reassuring. Short sentences. Never hype, never anxious. Cue whispers; it does not shout.
- **Name usage:** Always "Cue" (capital C) in prose. The wordmark is set in Geist at weight 650 with tight tracking (`-0.035em`).

## Logo mark

An open speech arc with a signal dot resting in the gap. It is the moment the right words arrive.

- Source: `apps/desktop/src/renderer/public/brand/cue-mark.svg`
- React component: `CueMark` in `apps/desktop/src/renderer/brand/cue-mark.tsx`
  - `variant="tile"`: full-color app tile (default)
  - `variant="glyph"`: bare mark in `currentColor`, for inline use
- Keep clear space of at least 25% of the mark width. Do not recolor the tile, rotate the arc, or separate the dot from the arc.

## Color

Dark is the signature experience. Light mode uses the same hues at higher contrast.

| Token                  | Role                              | Approx. hex |
| ---------------------- | --------------------------------- | ----------- |
| `--brand-1`            | Lavender, gradient start          | `#A78BFA`   |
| `--brand-2`            | Cue Violet, primary               | `#6D5BFF`   |
| `--brand-3`            | Signal Cyan, gradient end, "live" | `#22D3EE`   |
| `--background` (dark)  | Midnight ink                      | `#0B0A14`   |
| `--background` (light) | Mist                              | `#F6F5FC`   |

- **Brand gradient:** `--brand-gradient`, 135° from Lavender through Cue Violet to Signal Cyan. Use it for primary actions, the listening orb, and the answer border. Use it sparingly; it is the accent, not the canvas.
- **Signal Cyan** means "live" (listening, capturing, monitoring). Do not use it for anything else.
- Tokens are defined in OKLCH in `apps/desktop/src/renderer/styles/globals.css`.

## Typography

- **Geist Variable** for UI and display, **Geist Mono Variable** for code. Both are bundled locally through `@fontsource-variable/*` (CSP allows only `font-src 'self'`).
- Section labels: 10.5px, weight 600, uppercase, `0.09em` tracking (`.cue-label`).

## Surfaces and motion

- **Glass surfaces** (`.cue-surface`, and shared `Card`s): translucent fill, 20px backdrop blur, a hairline border, and a soft inner highlight, all over a slowly drifting aurora backdrop (`.cue-aurora`).
- **Answer panel** (`.cue-answer`): gradient hairline border that turns into a rotating conic border while an answer is generating.
- **Listening orb** (`.cue-orb`): breathes at rest, spins and emits cyan ripples while live.
- Motion is ambient and slow (4–30s loops) except for direct feedback (200ms or less). Everything collapses under `prefers-reduced-motion`.
