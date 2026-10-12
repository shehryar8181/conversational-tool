# Screen Coding Assistance (M28)

Explicit, consented coding help grounded in a manually captured M25 screenshot.

## Scope

M28 provides:

- A **Solve coding problem** action on a ready M25 capture
- Optional coding instruction (defaults to a full interview-style solve prompt)
- Reuse of M27 image consent, multimodal upload, and provider adapters
- Reuse of M23 Coding Mode solution policies for this request only
- Screen-specific interpretation of visible problems, signatures, constraints, and starter code
- Results in the existing answer panel (Markdown / fenced code)

M28 does **not** provide:

- Automatic coding on capture, screen-change, or transcript questions
- Persistent conversation-mode changes when screen coding runs
- OCR libraries or third-party text-extraction APIs
- Screen debugging workflows (M29; see `screen-debugging-assistance.md`)
- Code execution, compilers, IDE integration, or screenshot history

## Architecture

```text
Renderer (Solve coding problem + consent + optional instruction)
  → desktopAPI.screenVision.understand({ purpose: 'coding', pngBytes, … })
  → main: authenticated POST /api/v1/me/screen-vision/understand
  → AnswerEngine with screenTask=coding + M23 coding policy + screen interpretation
  → OpenAI Responses adapter (image as data URL, store:false)
  → answer text → desktop answer panel
```

One multimodal request performs interpretation and coding assistance together — no separate OCR or classifier call.

| Field / route | Purpose |
| ------------- | ------- |
| `purpose: 'coding'` | Selects M28 screen-coding policy |
| `purpose: 'understand'` (default) | Preserves M27 Vision Understanding |
| `desktop:screen-vision:understand` | Shared allowlisted IPC |
| `POST /api/v1/me/screen-vision/understand` | Shared authenticated endpoint |

## Consent

Preference key: `desktop.vision.disclosure.v1` (shared with M27).

Capturing, monitoring (M26), or Suggest answer never counts as image-transmission consent.

## Privacy

- Opt-in, explicit action only
- Transient local PNG until clear/replace/sign-out
- No disk/DB/analytics image storage
- Logs include capture ids, purpose, and sizes only — never image bytes

## Testing

```powershell
pnpm --filter @project/ai test -- screen-coding vision multimodal coding-interview
pnpm --filter @project/desktop test -- screen-vision screen-capture screen-change
```

Live provider validation requires API credits and a vision-capable model. Mocked tests do not prove live coding quality.
