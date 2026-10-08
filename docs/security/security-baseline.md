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

## Electron boundary (M1)

- `nodeIntegration` is disabled
- remote module is not enabled
- `contextIsolation` is enabled
- sandboxing is enabled where compatible
- renderer access uses a minimal named preload bridge only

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

## Payment note

Stripe/payment processing is intentionally postponed. Do not add payment credentials or SDK integration until the dedicated billing milestone.
