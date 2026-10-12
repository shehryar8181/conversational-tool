# Screen Vision Understanding (M27)

Explicit, consented AI analysis of a manually captured M25 screenshot.

## Scope

M27 provides:

- An **Understand screen** action on a ready M25 capture
- First-use disclosure that the screenshot will be sent to the configured AI provider
- Provider-neutral multimodal input (text + image) through M16
- Grounded visual explanation policy (uncertainty-aware; no invented details)
- Results in the existing answer panel

M27 does **not** provide:

- Automatic analysis on capture, screen-change, or transcript questions
- OCR libraries or third-party text-extraction APIs
- Screen coding solutions (M28; see `screen-coding-assistance.md`) or screen debugging workflows (M29)
- Screenshot history, persistence, or a new image database

## Architecture

```text
Renderer (Understand screen + consent)
  → desktopAPI.screenVision.understand({ pngBytes, captureId, … })
  → main: authenticated POST /api/v1/me/screen-vision/understand
  → AnswerEngine + vision policy + multimodal TextGenerationRequest
  → OpenAI Responses adapter (image as data URL, store:false)
  → answer text → desktop answer panel
```

Images never travel on the realtime WebSocket (24 KiB message limit). Text-only assistance remains unchanged and never silently includes a screenshot.

| Channel / route                         | Purpose                                      |
| --------------------------------------- | -------------------------------------------- |
| `desktop:screen-vision:understand`      | Allowlisted IPC for authenticated upload     |
| `POST /api/v1/me/screen-vision/understand` | Session-authenticated vision analysis     |

## Configuration

| Variable              | Role                                                |
| --------------------- | --------------------------------------------------- |
| `OPENAI_MODEL`        | Default text assistance model                       |
| `OPENAI_VISION_MODEL` | Multimodal model for M27 (defaults to `OPENAI_MODEL`) |

Use a vision-capable model (for example `gpt-4.1-mini`). If the model rejects image input, the API returns a clear capability error.

## Consent

Preference key: `desktop.vision.disclosure.v1`.

Capturing, monitoring (M26), or ordinary Suggest answer never counts as vision consent.

## Privacy

- Opt-in, explicit action only
- Transient local PNG until clear/replace/sign-out
- No disk/DB/analytics image storage
- Logs include capture ids and sizes only — never image bytes

## Testing

```powershell
pnpm --filter @project/ai test -- vision multimodal
pnpm --filter @project/desktop test -- screen-vision screen-capture screen-change
pnpm --filter @project/config test -- assistance-config
```

Live provider validation requires API credits and a vision-capable model. Mocked tests do not prove live image quality.
