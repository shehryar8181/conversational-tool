# Screen Capture (M25)

User-initiated snapshot capture of a screen or application window inside the Electron desktop assistant.

## Scope

M25 provides:

- Explicit source discovery (screens and windows)
- Explicit user selection and capture
- In-memory preview, recapture, and clear
- Secure main-process capture over allowlisted IPC

M25 does **not** provide:

- Continuous recording or background monitoring (see [Screen Change Detection (M26)](./screen-change-detection.md))
- Vision / OCR / image understanding (M27)
- Screen-based coding assistance (M28)
- Screen-based debugging assistance (M29)
- Automatic AI upload, persistence, history, or transcript attachment

## Architecture

```text
Renderer (Screen Capture UI)
  → desktopAPI.screenCapture.listSources / capture
  → preload allowlisted IPC
  → main: desktopCapturer.getSources
  → NativeImage thumbnail → PNG bytes
  → transient renderer preview (blob URL)
```

Privileged Electron APIs stay in the main process. The renderer never receives `desktopCapturer`, filesystem access, or arbitrary IPC.

| Channel                               | Purpose                                      |
| ------------------------------------- | -------------------------------------------- |
| `desktop:screen-capture:list-sources` | Enumerate sanitized screens/windows + thumbs |
| `desktop:screen-capture:capture`      | Capture one selected source as PNG bytes     |

Sender trust uses the same primary-window validation as other privileged handlers. The primary
window’s `file:` renderer URL is trusted in both packaged builds and unpackaged
`electron .` / `pnpm start` (which load `dist/renderer` via `loadFile` while `app.isPackaged`
remains false). After main-process changes, **fully quit and restart** the desktop app — a
stale main process will not have the screen-capture IPC handlers even if the renderer was
reloaded.

## Resource limits

| Limit               | Value                                    |
| ------------------- | ---------------------------------------- |
| List thumbnail size | 0×0 (skip thumbnails during enumeration) |
| Screen enum timeout | 5 s                                      |
| Window enum timeout | 8 s                                      |
| Capture timeout     | 12 s                                     |
| Capture max edge    | 1920 px                                  |
| Max pixels          | 1920×1920                                |
| Max PNG payload     | 8 MiB                                    |
| Max sources         | 48                                       |

Listing asks Electron for screens and windows separately with zero-size thumbnails so Windows DWM thumbnail generation cannot hang the picker. Capture still requests a bounded high-resolution snapshot for the selected source only. Oversized or empty images fail with a sanitized error; the previous capture is kept on failed replacement. Enumeration failures and timeouts keep the picker open with Retry.

## Privacy

- Capture runs only after an explicit user action.
- Capture state is session-memory only (cleared on clear, sign-out, and window dispose).
- No disk, database, Redis, analytics, or AI-provider transmission in M25.
- Logs include counts/dimensions only — never image bytes or full sensitive titles beyond the truncated label used for capture metadata.

## CSP

Preview uses blob URLs. CSP `img-src` allows `'self' data: blob:` so large captures are not forced into base64 data URLs.

## Testing

```powershell
pnpm --filter @project/desktop test -- screen-capture
```

Native IPC smoke (list + capture through preload, no mocks):

```powershell
pnpm --filter @project/desktop build
$env:SCREEN_CAPTURE_SMOKE_MODE="unpackaged-file"
electron apps/desktop/scripts/screen-capture-ipc-smoke.cjs
```

Automated unit tests mock `desktopCapturer`. The smoke script exercises real Electron capture on the host.
