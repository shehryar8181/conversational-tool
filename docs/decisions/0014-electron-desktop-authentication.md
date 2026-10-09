# 0014 — Electron desktop authentication

## Status

Accepted

## Context

M11 delivered a secure floating Electron shell with typed IPC. Customer accounts already authenticate through Better Auth on the Fastify API (`/api/v1/auth/*`) with HttpOnly session cookies, and `/api/v1/me` returns the allowlisted profile. Packaged renderers load from `file://`, so credentialed browser fetches from the renderer cannot safely share the same cookie/CORS model as `http://localhost:3000`.

## Decision

1. Keep **Better Auth + Fastify** as the sole authentication authority. Do not add a desktop JWT store, second user table, or parallel session system.
2. Perform authentication HTTP calls in the **Electron main process** using `session.fromPartition('persist:desktop-auth').fetch`, so session cookies remain HttpOnly in a persistent partition across restarts.
3. Expose only narrow preload methods: `getSnapshot`, `signIn`, `signOut`, `openExternalPath`, and `onAuthStateChanged`.
4. Send an explicit `Origin` header (`DESKTOP_AUTH_ORIGIN`, defaulting to the Vite origin in development and the customer-web origin when packaged). That origin must appear in `AUTH_TRUSTED_ORIGINS` / `API_CORS_ORIGINS`.
5. Treat network/server failures during session restore as recoverable `error` state — never as confirmed sign-out.
6. Host register / forgot-password / verify-email on the **customer web app**; open them through the trusted external-link allowlist.
7. Defer device registration until a later milestone unless the backend contract requires it for session validity (it does not today).

## Consequences

- Desktop and web users share the same accounts and session rules (verification, disabled/suspended accounts, rate limits).
- Packaged builds require `DESKTOP_API_URL` and `DESKTOP_WEB_URL`; they never silently fall back to localhost.
- Renderer state is presentation only; server session cookies remain the source of truth.
