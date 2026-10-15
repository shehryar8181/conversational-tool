# Security baseline

Documented from day one. Advanced security systems arrive in later milestones.

1. Secrets never enter source control.
2. Secrets must never be placed in renderer/client code.
3. Electron renderer does not receive server secrets.
4. API keys are server-side only.
5. Authentication tokens will not be logged.
6. Sensitive request payloads must not be logged by default.
7. Screenshots and microphone/audio data are considered sensitive.
8. Raw sensitive content should not be persisted unless a later milestone explicitly requires it.
9. Shared packages must not silently access `process.env` (only configuration modules may).
10. Admin functionality must remain isolated from customer-facing functionality.
11. Production error responses must not expose stack traces.
12. Dependency installation must use the committed lockfile (`pnpm-lock.yaml`).

## Electron boundary (M1 / M11)

- `nodeIntegration` is disabled
- remote module is not enabled
- `contextIsolation` is enabled
- sandboxing is enabled where compatible
- `webSecurity` remains enabled
- renderer access uses a minimal named preload bridge only (`window.desktopAPI`)
- no generic IPC send/invoke API and no raw `ipcRenderer` exposure
- privileged IPC channels are allowlisted and payload-validated
- IPC sender validation requires the primary window WebContents and expected renderer origin (`http://localhost:5173` in development, renderer-root `file:` URLs when loading from disk)
- `file:` navigation and IPC trust are limited to the built renderer directory (not arbitrary local HTML)
- navigation is restricted to the configured renderer entry; unexpected window creation is denied
- `window.open` external opens are allowlisted (customer web origin); arbitrary HTTPS is rejected
- Electron permissions default to deny (microphone, camera, screen capture, notifications, geolocation, unknown)
- external links (if any) are opened only through main-process HTTPS validation
- packaged builds load the local renderer and must not depend on a development server
- packaged artifacts must not include `.env`, credentials, or secret material
- desktop startup must not require PostgreSQL, Redis, API, auth secrets, or AI credentials
- authentication, capture, and AI capabilities are deferred; do not pre-grant their permissions

## Local Docker infrastructure (M2)

1. Never commit `.env`.
2. Never commit production credentials.
3. Development credentials in `.env.example` are clearly labeled development-only.
4. Do not reuse local passwords in production.
5. Do not put cloud provider credentials into Docker Compose.
6. Do not log passwords or connection strings containing credentials.
7. Do not expose PostgreSQL or Redis to the public internet.
8. Published ports (`5432`, `6379`) are for local development only.
9. Do not publish infrastructure credentials in docs using realistic production secrets.
10. Do not store credentials in Git history.
11. Local Redis is not a production security posture; production Redis hardening comes later.

## Database (M3)

1. `DATABASE_URL` is server-only.
2. `DATABASE_URL` is never exposed to Next.js client components.
3. `DATABASE_URL` is never sent to Electron.
4. Database credentials are never logged.
5. Database errors returned from the API are sanitized (no SQL, hosts, credentials, or stack traces).
6. PostgreSQL remains local-only during development.
7. No direct browser-to-PostgreSQL connections.
8. No direct Electron-to-PostgreSQL connections.
9. No database credentials inside source code.
10. No credentials committed to Git.
11. Repository queries use parameterized Drizzle operations.
12. Do not construct SQL by concatenating user-provided strings.
13. Soft-deleted users/workspaces are excluded from normal access patterns.
14. Future tenant/workspace boundaries must remain representable in the schema.
15. `DB_LOG_QUERIES` defaults to false and is development-only diagnostics.

## Redis (M4)

1. `REDIS_URL` is server-only.
2. Redis credentials are never committed.
3. Redis credentials / `REDIS_URL` are never logged.
4. Browser code never talks directly to Redis.
5. Electron never talks directly to Redis.
6. Queue payloads are validated before processing.
7. Arbitrary module/function execution from job payloads is forbidden.
8. Redis is not trusted as permanent business storage.
9. Production Redis credentials are separate from local credentials.
10. Raw Redis commands stay in infrastructure packages (`@project/redis` / `@project/queue`) where practical.
11. Production errors must not expose Redis internals.
12. Redis keys outside BullMQ use a project namespace; BullMQ uses its supported prefix mechanism.
13. Tests must not run global destructive commands such as `FLUSHALL`.

## Queues (M4)

1. Job payloads are treated as untrusted input.
2. Job types are allowlisted in the processor registry.
3. Job IDs are not arbitrary executable code.
4. Sensitive payloads are not logged by default.
5. Retries must not cause unintended duplicate permanent business side effects (design for idempotency).
6. Queue state is never treated as authoritative permanent business data.
7. Unknown job types fail safely without crashing the worker process.

## HTTP API (M5)

1. API input is untrusted.
2. Every route validates its external input.
3. Error responses must not leak internal details.
4. Request logs must exclude sensitive bodies.
5. API request IDs must be safe and bounded.
6. CORS is not authentication.
7. Secrets remain server-only.
8. Browser and Electron clients never access PostgreSQL or Redis directly.
9. Development-only routes must be absent or disabled in production.
10. OpenAPI UI must be disabled in production by default; OpenAPI JSON must not remain publicly exposed when the UI is disabled.
11. Cookie-authenticated API mutations must reject untrusted Origins (CSRF defense-in-depth); Better Auth retains its own CSRF/origin checks on auth routes.
12. Costly authenticated AI/upload routes apply per-user request rate limits in addition to M38 quotas.
13. Body limits apply before future upload-specific design.
14. Unexpected exceptions are handled centrally.
15. No API handler may dynamically execute code based on request input.
16. Future authentication must be implemented through dedicated auth infrastructure, not improvised per route.
17. Future authorization must be enforced server-side.
18. Admin APIs must receive stricter authorization boundaries when implemented.
19. Sensitive data must not be included in request IDs, logs, or URLs.
20. See [m49-hardening.md](./m49-hardening.md) for the M49 threat review and remediations.

## Authentication (M6)

1. Passwords are processed by Better Auth (framework-managed hashing).
2. Passwords are never logged or stored in plaintext.
3. Authentication secrets (`BETTER_AUTH_SECRET`) are server-only.
4. Session cookies are HttpOnly.
5. Production cookies are Secure.
6. Trusted origins are explicit (`AUTH_TRUSTED_ORIGINS` / CORS allowlist).
7. CORS is not authentication.
8. Session validity is determined by the server (PostgreSQL-backed sessions).
9. User-provided IDs cannot establish identity.
10. Disabled/deleted accounts cannot authenticate.
11. Authentication endpoints are rate-limited (database-backed).
12. Reset and verification tokens are not logged.
13. Account-existence information must be minimized in public responses.
14. Email verification is required for production onboarding.
15. Development shortcuts (disabled verification / unavailable email) are not permitted in production.
16. Authentication handlers are not copied separately into each application — Fastify + `@project/auth` is authoritative.
17. Electron must not receive server secrets.
18. Browser clients must not receive password hashes or session secrets.
19. Administrative permissions are separate from ordinary authentication.
20. Real transactional email delivery must be integrated before production account onboarding.
21. Authentication schema changes must use committed Drizzle migrations.

## Account, workspaces, and devices (M7)

1. The current authenticated user is derived from the verified server-side session.
2. Client-provided user IDs never establish ownership.
3. Device queries are scoped to the authenticated user.
4. Workspace membership is checked server-side.
5. Personal workspace creation is idempotent.
6. Database uniqueness protects workspace/device ownership invariants.
7. Device installation IDs are not authentication secrets.
8. Device revocation is distinct from session revocation.
9. Device registration does not imply paid-plan authorization.
10. Session tokens are never returned in account APIs.
11. Profile endpoints allowlist editable fields.
12. Email cannot be changed through ordinary profile updates.
13. User status and deletion fields cannot be modified by customer requests.
14. Workspace OWNER is not a platform administrator.
15. Workspace+membership provisioning is transactional.
16. Authentication/session ownership is enforced through the authoritative Better Auth integration.
17. Account deletion is not considered complete until the future privacy milestone defines all associated data cleanup.

## Customer web application (M8)

1. The Next.js web app is a client of Fastify + Better Auth; it does not host a second auth server.
2. Browser bundles may include only public API origin configuration (`NEXT_PUBLIC_API_URL`).
3. Passwords and session secrets are never stored in `localStorage`.
4. Protected UI guards are UX only; API authorization remains authoritative.
5. Return/redirect paths are validated to prevent open redirects.
6. Credentialed requests and trusted-origin checks must not be weakened for frontend convenience.
7. Authenticated account data must not be publicly cached/prerendered across users.

## Administrative authorization (M9)

1. Administrative access requires both an authenticated user and an active admin grant.
2. Customer workspace roles do not grant platform-admin access.
3. The browser cannot grant admin privileges to itself.
4. Administrative role checks are performed server-side.
5. Admin grants are stored in PostgreSQL (`admin_users`).
6. Suspended administrators are denied immediately on subsequent authorization checks.
7. Bootstrap is a controlled local/operator command (`pnpm admin:bootstrap`).
8. No default administrator credentials exist.
9. No public endpoint can grant the first `SUPER_ADMIN`.
10. The initial admin grant and audit event commit atomically.
11. Admin audit metadata is allowlisted and sanitized.
12. Audit logs do not contain authentication secrets.
13. Server secrets are never exposed to `apps/admin`.
14. Admin API routes are separated under `/api/v1/admin`.
15. Client-side route protection is not an authorization boundary.
16. Production cannot use the development-only bootstrap verification override.
17. A valid customer login does not imply administrative access.

## Shared UI package (M10)

1. `@project/ui` is presentation-only and must not read server secrets or environment credentials.
2. Shared components must not contain database, Redis, queue, or Better Auth server imports.
3. Theme preference storage (if enabled) must never store authentication or session data.
4. Do not use `dangerouslySetInnerHTML` with user-controlled content in shared UI.
5. Admin authorization remains server-side; shared navigation components cannot grant privileges.

## Payment note

Paddle Billing is the selected payment provider (M59–M61). Keep API keys and webhook secrets server-side only. Live public checkout remains M62 (`PADDLE_ALLOW_LIVE_CHECKOUT`). Validate with `pnpm billing:validate`. See [paddle-billing.md](../architecture/paddle-billing.md) and [paddle-production-billing.md](../operations/paddle-production-billing.md).
