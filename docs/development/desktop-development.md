# Desktop development (Electron)

## Prerequisites

- Node.js `24.12` and pnpm `10.17.1`
- Windows is the primary supported desktop target
- Docker/PostgreSQL/Redis/API are **not** required to run the desktop shell

## Install

From the repository root:

```powershell
pnpm install
```

## Start in development

```powershell
pnpm --filter @project/desktop dev
```

This:

1. Starts the Vite renderer on `http://localhost:5173`
2. Compiles main + preload
3. Launches Electron with `VITE_DEV_SERVER_URL`

Hot reload applies to renderer changes. Main/preload changes require restarting the desktop dev process.

## Quality commands

```powershell
pnpm --filter @project/desktop lint
pnpm --filter @project/desktop typecheck
pnpm --filter @project/desktop test
pnpm --filter @project/desktop build
```

Root shortcuts:

```powershell
pnpm desktop:test
```

## Packaging (unsigned development artifact)

```powershell
pnpm desktop:package
pnpm desktop:package:inspect
```

`package` builds main/preload/renderer and produces an unpacked Windows directory under `apps/desktop/release/` via electron-builder (`--dir`). It does **not** sign or publish.

`package:inspect` fails if forbidden secret-like filenames are present, if the executable/app resources are missing, or if the packaged renderer still references the Vite development server.

## Testing notes

Automated coverage includes:

- IPC channel allowlist and payload validation
- sender-trust helpers
- navigation / CSP helpers
- BrowserWindow security configuration checks
- preload surface checks
- renderer shell component tests with a mocked `desktopAPI`

These tests run without a visible GUI.

### Windows runtime smoke checklist

On a Windows machine with a desktop session:

1. `pnpm --filter @project/desktop dev`
2. Confirm the floating shell renders with shared UI styling
3. Drag the header; confirm controls remain clickable
4. Toggle always-on-top
5. Minimize and restore from the taskbar
6. Close the window and confirm the process exits (no tray persistence)
7. Build/package and launch the unpacked executable without Vite running

#### Validated on this milestone (Windows 10)

- Development launch succeeded (`Desktop application ready`, Vite on `:5173`)
- Default-deny permission policy denied media/geolocation checks at startup
- `pnpm desktop:package` produced `apps/desktop/release/win-unpacked/Conversational Tool.exe`
- `pnpm desktop:package:inspect` passed (asar present, no secret-like files)
- Packaged executable launched with a visible application window without a development server

Interactive drag/minimize/always-on-top clicks should be confirmed manually in the floating shell after launch. Automated tests cover the IPC contract and shell UI bindings.

If a CI host lacks a GUI, document that limitation and rely on automated tests plus a local smoke pass.

## Troubleshooting

### Preload / `desktopAPI` missing

- Confirm `dist/preload/index.js` exists after build/dev compile
- Confirm BrowserWindow `webPreferences.preload` points at that file
- Restart Electron after preload changes

### IPC rejected

- Check the sender is the primary window
- In development, confirm the renderer origin is `http://localhost:5173`
- In packaged mode, confirm the renderer loaded from `file:`

### Missing CSS / unstyled UI

- Ensure `@project/ui` is built (`pnpm --filter @project/ui build`)
- Confirm `globals.css` `@source` globs include `packages/ui` and the renderer
- Rebuild the renderer (`pnpm --filter @project/desktop build`)

### Port 5173 already in use

Stop the existing Vite/desktop process, or change only with coordinated updates to `vite.config.ts` and sender-trust defaults.

## Security reminders

- Do not expose `ipcRenderer` or generic channel send helpers
- Do not add Node integration to the renderer
- Do not forward server secrets into renderer configuration
- Do not grant microphone/screen permissions in M11
