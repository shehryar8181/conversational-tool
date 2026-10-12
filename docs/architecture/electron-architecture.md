# Electron architecture (M11–M12)

Windows-first desktop foundation for Conversational Tool, including central Better Auth session integration.

## Process boundaries

```text
Electron main
  → native window lifecycle, IPC handlers, security policy
  → auth HTTP via persist:desktop-auth session.fetch → Fastify / Better Auth

Preload
  → contextBridge desktopAPI (typed, allowlisted)

React renderer
  → Tailwind CSS + shadcn/ui via @project/ui
  → auth UI state driven by desktopAPI.auth snapshots
```

| Layer    | Responsibility                                                                              |
| -------- | ------------------------------------------------------------------------------------------- |
| Main     | App lifecycle, BrowserWindow, IPC validation, navigation/permission policy, auth cookie jar |
| Preload  | Expose `window.desktopAPI` only; translate approved invoke/event subscriptions              |
| Renderer | Floating assistant shell UI; no Node.js, no raw IPC, no server secrets                      |

The renderer must not import `@project/db`, `@project/redis`, `@project/queue`, or server-only `@project/auth`.

## Primary window

- Single frameless floating assistant window
- Compact defaults (`420×560`, minimum `360×420`)
- Always-on-top defaults to on; toggleable through approved IPC
- Geometry and always-on-top preference persist in main-process `userData/window-settings.json`
- Invalid persisted values are discarded and replaced with safe defaults
- Close quits the application (no tray / autostart in M11)

## Approved IPC contract

Invoke channels:

| Channel                            | Purpose                      |
| ---------------------------------- | ---------------------------- |
| `desktop:application:get-info`     | Product name / version / env |
| `desktop:window:minimize`          | Minimize primary window      |
| `desktop:window:close`             | Close primary window         |
| `desktop:window:set-always-on-top` | `{ enabled: boolean }`       |
| `desktop:window:get-state`         | Safe window-state snapshot   |
| `desktop:auth:get-snapshot`        | Restore / read session       |
| `desktop:auth:sign-in`             | Email/password sign-in       |
| `desktop:auth:sign-out`            | Server sign-out              |
| `desktop:auth:open-external`       | Allowlisted web account URLs |

Event channels:

| Event                          | Payload               |
| ------------------------------ | --------------------- |
| `desktop:window:state-changed` | `WindowStateSnapshot` |
| `desktop:auth:state-changed`   | `DesktopAuthSnapshot` |

Preload surface:

```ts
window.desktopAPI.getApplicationInfo();
window.desktopAPI.windowControls.minimize();
window.desktopAPI.windowControls.close();
window.desktopAPI.windowControls.setAlwaysOnTop(enabled);
window.desktopAPI.windowControls.getState();
window.desktopAPI.windowControls.onStateChanged(callback); // returns unsubscribe
window.desktopAPI.auth.getSnapshot();
window.desktopAPI.auth.signIn({ email, password });
window.desktopAPI.auth.signOut();
window.desktopAPI.auth.openExternalPath('register' | 'forgot-password' | 'verify-email');
window.desktopAPI.auth.onAuthStateChanged(callback); // returns unsubscribe
```

There is no generic `send(channel)`, no raw `ipcRenderer`, and no filesystem/shell exposure.

## Sender trust policy

Privileged handlers accept calls only when:

1. A primary window exists
2. The sender WebContents id matches that primary window
3. The sender is not destroyed
4. The sender URL matches:
   - **Development:** Vite origin (`http://localhost:5173` by default)
   - **Packaged:** `file:` renderer URLs

Unexpected frames, child windows, and foreign origins are rejected.

## Navigation and permissions

- Primary navigation is limited to the configured renderer origin / packaged `file:` entry
- `window.open` is denied; HTTPS destinations may open externally through main-process validation only
- Electron permissions default to deny (microphone, camera, screen capture, geolocation, notifications, unknown)
- M11 does not request capture or media permissions

## Content Security Policy

CSP is applied by the main process:

- **Packaged:** scripts/connect restricted to `'self'`
- **Development:** additionally allows the Vite HTTP origin, HMR websocket, and `script-src 'unsafe-inline'` (required for Vite’s React Refresh preamble; without it the renderer fails to mount)
- `style-src` includes `'unsafe-inline'` for Tailwind/shadcn CSS variables

## Shared UI

Renderer styles import `@project/ui/globals.css` and Tailwind sources for:

- `packages/ui/src/**/*`
- `apps/desktop/src/renderer/**/*`

Desktop-specific chrome (assistant shell, window controls) stays in `apps/desktop`. Shared Button/Card/Badge/Alert/EmptyState/Tooltip come from `@project/ui`.

## Loading modes

| Mode        | Renderer source                                         |
| ----------- | ------------------------------------------------------- |
| Development | Vite at `VITE_DEV_SERVER_URL` / `http://localhost:5173` |
| Packaged    | Local `dist/renderer/index.html` via `loadFile`         |

Packaged builds ignore development server URLs.

## Authentication (M12)

- Main process calls `/api/v1/auth/*` and `/api/v1/me` with `credentials: 'include'`
- Cookies persist in Electron partition `persist:desktop-auth`
- Auth phases: `initializing` → `signed-out` | `authenticating` | `authenticated` | `signing-out` | `error`
- Network/server failures during restore use `error` (do not falsely invalidate the session)
- External account flows use `DESKTOP_WEB_URL` paths opened via approved `shell.openExternal`

## Feature boundaries

Implemented:

- Secure Electron shell
- Floating UI foundation
- Native window controls
- Shared Tailwind/shadcn styling
- Central Better Auth sign-in / session restore / sign-out

Implemented later (see feature docs):

- Microphone / system audio (M14)
- Transcription / realtime / assistance (M13–M24)
- Screen capture snapshots (M25) — see [screen-capture.md](./screen-capture.md)

Implemented later / partially:

- Screen change detection / vision / screen coding-debugging (M26–M29)
- Desktop updater + release packaging foundation (M48) — production HTTPS feed + Authenticode signing remain fail-closed until M62
- Cross-platform security hardening (M49) — renderer-root `file:` trust, allowlisted external opens, web/admin CSP; see docs/security/m49-hardening.md

Not implemented (later milestones):

- Device registration UI
- Tray, autostart
- Authenticode certificate acquisition / production update publishing (M62)
- Privacy export/deletion (M50), observability platform (M51), production cutover (M62)
