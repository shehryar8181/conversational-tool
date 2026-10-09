# 0010 — Customer web authentication and account portal

## Status

Accepted

## Context

M6/M7 established Fastify + Better Auth as the authoritative identity and account backend. Customers needed a first functional web portal without creating a second auth system or marketing site.

## Decision

1. Use the **Better Auth React client** in `apps/web` against Fastify `/api/v1/auth/*`.
2. Keep Fastify + `@project/auth` as the only authentication/authorization authority.
3. Use separate frontend feature services over a typed API client for account/workspace/device/session APIs.
4. Protect `/app/*` with a client session-aware layout for UX; the API remains the security boundary.
5. Expose only `NEXT_PUBLIC_API_URL` (API origin) to the browser; never expose server secrets.

## Consequences

- Local cookie success depends on aligning web and API hosts (`localhost`).
- Marketing pages, admin UI, Electron auth, design system, and billing remain later milestones.
