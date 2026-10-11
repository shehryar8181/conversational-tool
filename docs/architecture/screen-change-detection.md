# Screen Change Detection (M26)

Opt-in visual change monitoring for a user-selected M25 screen or application window.

## Scope

M26 provides:

- Explicit Start / Stop monitoring for one validated M25 source
- Low-resolution sampling through the same Electron `desktopCapturer` pathway as M25
- Deterministic grayscale difference detection with a moving baseline
- Compact UI status (Stopped / Starting / Monitoring / Change detected / failures)

M26 does **not** provide:

- Vision understanding, OCR, or semantic interpretation (M27)
- Screen coding assistance (M28)
- Screen debugging assistance (M29)
- AI uploads, persistence, transcript entries, or answer generation from screenshots

## Architecture

```text
Renderer (Start monitoring)
  → desktopAPI.screenChange.start({ sourceId })
  → preload allowlisted IPC
  → main: sample via desktopCapturer (≤128px thumb) → normalize ≤64×36 grayscale
  → establish baseline (no change event)
  → schedule next sample after previous completes (~2s)
  → compare → optional change event metadata (no image bytes)
  → desktop:screen-change:state → renderer status
```

Comparison runs in the main process so status events never carry PNG bytes, bitmaps, or data URLs.

| Channel                               | Purpose                                      |
| ------------------------------------- | -------------------------------------------- |
| `desktop:screen-change:start`         | Start monitoring a validated source id       |
| `desktop:screen-change:stop`          | Stop monitoring and clear baseline           |
| `desktop:screen-change:get-snapshot`  | Read current monitoring status               |
| `desktop:screen-change:state` (event) | Push status / change metadata to renderer    |

## Detection parameters

| Constant                         | Value | Role                                      |
| -------------------------------- | ----- | ----------------------------------------- |
| Compare max size                 | 64×36 | Aspect-preserving luminance frame         |
| Sample thumbnail max             | 128   | Fresh capture edge before compare resize  |
| Sample interval                  | 2 s   | Scheduled after each sample completes     |
| Pixel luma delta                 | 18    | Per-pixel change gate                     |
| Changed-pixel ratio              | 6%    | Meaningful-change threshold               |
| Mean absolute difference         | 8     | Alternate meaningful-change threshold     |
| Confirmation samples             | 2     | Consecutive hits before emitting (~2–4 s) |
| Max consecutive failures         | 3     | Fatal stop after repeated sample errors   |

The first successful sample is the baseline and does not emit a change event. After a confirmed change, the baseline advances to the confirming sample so a later distinct transition can be detected.

## Privacy

- Monitoring is off by default and requires an explicit Start after a valid source is selected.
- Samples and baselines are transient main-process memory only.
- No disk, database, analytics, AI-provider, or transcript attachment.
- Logs include ratios/dimensions/session ids only — never image bytes.

## Testing

```powershell
pnpm --filter @project/desktop test -- screen-change
pnpm --filter @project/desktop test -- screen-capture
```

Algorithm and lifecycle tests are mocked. Native desktop sampling validation requires a graphical session and a fresh desktop restart after main-process changes.

Native IPC smoke (list source → start baseline → stop, no image bytes in status):

```powershell
pnpm --filter @project/desktop build
$env:SCREEN_CHANGE_SMOKE_MODE='packaged'
electron apps/desktop/scripts/screen-change-ipc-smoke.cjs
```

This proves real `desktopCapturer` baseline sampling over allowlisted IPC. It does **not** prove interactive UI change detection against live screen content transitions.
