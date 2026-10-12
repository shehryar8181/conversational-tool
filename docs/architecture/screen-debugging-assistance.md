# Screen Debugging Assistance (M29)

Explicit, consented diagnosis of failures visible in a manually captured M25 screenshot.

## Scope

M29 provides:

- A **Diagnose screen** action on a ready M25 capture
- Optional debugging instruction (defaults to an evidence-based diagnose prompt)
- Reuse of M27 image consent, multimodal upload, and provider adapters
- Reuse of M24 Debugging Mode diagnostic policies for this request only
- Screen-specific interpretation of visible errors, stack traces, tests, logs, and code
- Results in the existing answer panel (Markdown / fenced code)

M29 does **not** provide:

- Automatic diagnosis on capture, screen-change, or transcript questions
- Persistent conversation-mode changes when screen debugging runs
- OCR libraries, code execution, compilers, terminals, IDE integration, or repository access
- Screenshot history or a new diagnostic database
- Later roadmap milestones (M30+)

## Architecture

```text
Renderer (Diagnose screen + consent + optional instruction)
  → desktopAPI.screenVision.understand({ purpose: 'debugging', pngBytes, … })
  → main: authenticated POST /api/v1/me/screen-vision/understand
  → AnswerEngine with screenTask=debugging + M24 debugging policy + screen interpretation
  → OpenAI Responses adapter (image as data URL, store:false)
  → answer text → desktop answer panel
```

One multimodal request interprets the image and produces the diagnosis — no separate OCR or classifier call.

| Field / route | Purpose |
| ------------- | ------- |
| `purpose: 'debugging'` | Selects M29 screen-debugging policy |
| `purpose: 'coding'` | Preserves M28 Screen Coding Assistance |
| `purpose: 'understand'` (default) | Preserves M27 Vision Understanding |
| `desktop:screen-vision:understand` | Shared allowlisted IPC |
| `POST /api/v1/me/screen-vision/understand` | Shared authenticated endpoint |

## Consent

Preference key: `desktop.vision.disclosure.v1` (shared with M27/M28).

Capturing, monitoring (M26), or Suggest answer never counts as image-transmission consent.

## Privacy

- Opt-in, explicit action only
- Transient local PNG until clear/replace/sign-out
- No disk/DB/analytics image storage
- Logs include capture ids, purpose, and sizes only — never image bytes

## Testing

```powershell
pnpm --filter @project/ai test -- screen-debugging vision multimodal debugging-interview
pnpm --filter @project/desktop test -- screen-vision screen-capture screen-change
```

Live provider validation requires API credits and a vision-capable model. Mocked tests do not prove live diagnostic quality.
