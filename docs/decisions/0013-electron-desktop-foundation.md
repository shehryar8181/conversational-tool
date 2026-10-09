# 0013 — Electron desktop foundation

## Status

Accepted

## Context

M1–M10 established the monorepo, infrastructure, API, authentication, customer/admin web apps, and shared Tailwind/shadcn UI. The product’s primary real-time surface will be a desktop overlay for conversational assistance, but authentication, capture, transcription, and AI engines are not ready. M11 needs a secure Windows-first Electron foundation that can launch offline, reuse `@project/ui`, and expose only narrowly validated native window operations.

## Decision

1. **Electron** remains the Windows-first desktop runtime in `apps/desktop`.
2. Keep the existing **Vite + esbuild + TypeScript** toolchain; do not replace it with a competing Electron framework or bundler.
3. Enforce strict **main / preload / renderer** separation with `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, and `webSecurity: true`.
4. Expose a single typed preload API: **`window.desktopAPI`**.
5. Allowlist IPC invoke/event channels; validate payloads with Zod; validate sender WebContents against the primary window and expected development/packaged origins.
6. Integrate the renderer with **Tailwind CSS v4 + shadcn/ui via `@project/ui`** — no Bootstrap or second UI package.
7. Ship a **frameless floating assistant shell** with minimize, close, and always-on-top controls.
8. Persist only validated local window settings (geometry / always-on-top) in main-process user data.
9. Explicitly **exclude** authentication, audio/screen capture, AI, realtime, tray, autostart, auto-update, and code signing from M11.

## Consequences

- Desktop development and packaging can proceed independently of Docker, PostgreSQL, Redis, API, and AI credentials.
- Later milestones can extend the IPC allowlist and permission policy narrowly for auth, capture, and realtime without weakening process isolation.
- Shared UI changes in `@project/ui` flow to desktop through the same design tokens used by web/admin.
- Packaging uses electron-builder for unsigned local Windows artifacts; production signing arrives later.
