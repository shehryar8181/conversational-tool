# Security baseline

Documented from day one. Advanced security systems are out of scope for M1.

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

## Payment note

Stripe/payment processing is intentionally postponed. Do not add payment credentials or SDK integration until the dedicated billing milestone.
