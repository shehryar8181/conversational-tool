# Desktop development (Electron)

## Prerequisites

- Node.js `24.12` and pnpm `10.17.1`
- Windows is the primary supported desktop target
- For the floating shell alone, Docker/PostgreSQL/Redis/API are not required
- For **authentication (M12)**, start local infrastructure and the API (see [local-development.md](./local-development.md))

## Install

From the repository root:

```powershell
pnpm install
```

## Environment

Desktop reads these variables in the **main process** (never expose them to the renderer bundle):

| Variable              | Purpose                                       | Development default     |
| --------------------- | --------------------------------------------- | ----------------------- |
| `DESKTOP_API_URL`     | Fastify API origin                            | `http://localhost:3001` |
| `DESKTOP_WEB_URL`     | Customer web origin (account links)           | `http://localhost:3000` |
| `DESKTOP_AUTH_ORIGIN` | `Origin` header on main-process auth requests | `http://localhost:5173` |

Packaged builds **require** `DESKTOP_API_URL` and `DESKTOP_WEB_URL` (https, or http localhost only). They do not fall back to developer localhost defaults.

The API must trust the desktop auth origin:

```env
AUTH_TRUSTED_ORIGINS=http://localhost:3000,http://localhost:3002,http://localhost:5173
API_CORS_ORIGINS=http://localhost:3000,http://localhost:3002,http://localhost:5173
```

See `.env.example` and [0014-electron-desktop-authentication.md](../decisions/0014-electron-desktop-authentication.md).

## Start in development

```powershell
# Terminal A — infrastructure + API
pnpm infra:up
pnpm db:migrate
pnpm --filter @project/api dev

# Terminal B — desktop shell
pnpm --filter @project/desktop dev
```

This:

1. Starts the Vite renderer on `http://localhost:5173`
2. Compiles main + preload
3. Launches Electron with `VITE_DEV_SERVER_URL`

Hot reload applies to renderer changes. Main/preload changes require restarting the desktop dev process.

### Authentication behavior

- Sign-in uses Better Auth `POST /api/v1/auth/sign-in/email` from the main process
- Session cookies live in Electron partition `persist:desktop-auth` (HttpOnly where the server sets them)
- Profile identity comes from `GET /api/v1/me`
- Sign-out calls `POST /api/v1/auth/sign-out` then clears authenticated UI state
- Register / forgot password / verify email open the customer web app in the system browser
- Temporary API outages surface as a recoverable error; they do not claim the session is invalid

Device registration is intentionally not part of M12.

### Realtime transport (M13)

After authentication, the main process opens `ws(s)://<DESKTOP_API_URL>/api/v1/realtime` using the persistent auth cookie jar and `DESKTOP_AUTH_ORIGIN`. The renderer only observes typed realtime status via `desktopAPI.realtime`. See [realtime-protocol.md](../architecture/realtime-protocol.md).

### Live transcription (M14)

Microphone capture runs in the renderer after an explicit **Start listening** action. Audio chunks are forwarded through allowlisted IPC to the main-process realtime socket. Provider credentials stay on the API. See [live-transcription.md](../architecture/live-transcription.md).

Set `OPENAI_API_KEY` in the API environment for real provider sessions. Without a key, starts fail with a safe provider-unavailable error (no fake transcripts).

### Conversation answers (M15–M24)

Assistance preferences live in the Settings view (including **Behavioral interview**, **Technical interview**, **System design**, **Coding**, and **Debugging** modes). Answers are generated server-side through M15 detection → optional M20–M24 mode policy when that mode is active → optional M19 profile context (when personalization is enabled) → M17 depth-aware answer engine → M18 humanization policy inside the **same** M16 generation request (no default rewrite pass). The answer panel is plain text (fenced code and ASCII sketches preserve whitespace; no Mermaid/syntax-highlight/execution UI). Professional profile CRUD uses authenticated `GET/PUT/PATCH/DELETE /api/v1/me/professional-profile*` via main-process IPC. See [conversation-assistance.md](../architecture/conversation-assistance.md), [ai-answer-engine.md](../architecture/ai-answer-engine.md), [answer-humanization.md](../architecture/answer-humanization.md), [user-context-profile.md](../architecture/user-context-profile.md), [behavioral-interview-mode.md](../architecture/behavioral-interview-mode.md), [technical-interview-mode.md](../architecture/technical-interview-mode.md), [system-design-mode.md](../architecture/system-design-mode.md), [coding-interview-mode.md](../architecture/coding-interview-mode.md), and [debugging-interview-mode.md](../architecture/debugging-interview-mode.md).

### Screen capture (M25)

The assistant view includes an explicit **Screen capture** control. Users pick a screen or window, capture a snapshot, preview it in-memory, then recapture or clear. Capture uses main-process `desktopCapturer` over allowlisted IPC; images are not persisted, uploaded, or sent to AI providers in M25. See [screen-capture.md](../architecture/screen-capture.md).

After rebuilding main/preload, **fully quit** every desktop Electron process for this app and start again (`pnpm --filter @project/desktop start` or `pnpm --filter @project/desktop dev`). Reloading only the renderer leaves a stale main process without the capture IPC handlers and surfaces “Unable to list capture sources”.

`pnpm start` clears a leftover `VITE_DEV_SERVER_URL` so the built `file://` renderer loads when Vite is not running. If a stale Vite URL fails, the main process falls back to `dist/renderer` automatically.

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

Set production origins before packaging, for example:

```powershell
$env:DESKTOP_API_URL="https://api.example.com"
$env:DESKTOP_WEB_URL="https://app.example.com"
$env:DESKTOP_AUTH_ORIGIN="https://app.example.com"
pnpm desktop:package
```

`package:inspect` fails if forbidden secret-like filenames are present, if the executable/app resources are missing, or if the packaged renderer still references the Vite development server.

### Installer + update metadata (M48)

```powershell
pnpm desktop:package:installer
pnpm desktop:package:validate-update-metadata
```

`package:installer` builds a Windows NSIS x64 installer and electron-updater `latest.yml` under `apps/desktop/release/`. It does **not** publish to a live feed and does **not** Authenticode-sign (certificate acquisition → M62).

`package:validate-update-metadata` checks that `latest.yml` version matches `package.json`, the referenced artifact exists, and sha512 metadata is present. It does **not** verify code signatures or a live HTTPS feed.

### Desktop updater configuration

| Variable | Purpose |
| --- | --- |
| `DESKTOP_UPDATES_ENABLED` | Opt-in; default `false` (fail-closed) |
| `DESKTOP_UPDATE_FEED_URL` | HTTPS generic provider base URL (required when enabled in packaged builds) |
| `DESKTOP_CODE_SIGNING_CONFIGURED` | Operator assertion that signed release artifacts are available; required before install |
| `DESKTOP_UPDATE_ALLOW_MOCK` | Dev-only mock engine; ignored for packaged builds |

Development mode does not contact a production feed. Settings → **Application updates** exposes check/download/install when configured. Installing restarts the app and is blocked while transcription is active.

## Testing notes

Automated coverage includes:

- IPC channel allowlist and payload validation
- Auth request/response mapping and schema validation
- Auth security boundary source checks (trusted sender, no secret logging)
- Sender-trust helpers
- Navigation / CSP helpers
- BrowserWindow security configuration checks
- Preload surface checks
- Sign-in / authenticated shell component tests with a mocked `desktopAPI`
- Auth lifecycle hook tests (restore, outage, stale response, sign-out)

These tests run without a visible GUI.

### Windows runtime smoke checklist (auth)

On a Windows machine with a desktop session and local API:

1. Start API + desktop (`pnpm --filter @project/api dev`, `pnpm --filter @project/desktop dev`)
2. Confirm session initialization completes (no authenticated content flash)
3. Sign in with a valid local test account
4. Confirm name/email from the server appear
5. Close and reopen the app; confirm session restoration
6. Sign out; confirm the signed-out screen
7. Attempt invalid credentials; confirm a safe error
8. Stop the API briefly and retry session check; confirm the app reports a connection issue without claiming the session is invalid
9. Confirm floating-window controls still work
10. Confirm logs do not contain passwords or session cookies

#### Validated on prior milestone (Windows 10, M11 shell)

- Development launch succeeded (`Desktop application ready`, Vite on `:5173`)
- Default-deny permission policy denied media/geolocation checks at startup
- `pnpm desktop:package` produced `apps/desktop/release/win-unpacked/Conversational Tool.exe`
- `pnpm desktop:package:inspect` passed (asar present, no secret-like files)
- Packaged executable launched with a visible application window without a development server

Interactive auth smoke should be confirmed locally against a running API. Automated tests cover the IPC/auth contract and UI bindings.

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

### Sign-in rejected as untrusted origin

- Ensure `AUTH_TRUSTED_ORIGINS` includes `DESKTOP_AUTH_ORIGIN` (default `http://localhost:5173` in development)
- Restart the API after changing trusted origins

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
- Do not store session tokens in `localStorage` / `sessionStorage`
- Do not grant microphone/screen permissions in M12
- Do not log passwords, cookies, or authorization headers
