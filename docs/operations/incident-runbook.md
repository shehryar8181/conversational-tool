# Incident response runbook (M58)

Operational guide aligned with M55 production Compose and M51 observability. Optional remote alert webhooks remain **unconfigured until M62** — do not assume paging is active.

## Principles

1. Prefer read-only diagnosis before write actions.
2. Never run migrations or restores against an uncertain database URL.
3. Do not paste secrets, session cookies, or customer content into tickets or chat.
4. Application image rollback ≠ schema rollback. Prefer forward migrations.
5. Desktop clients are not containerized; treat updater failures separately from API outages.

## Safe diagnostic entry points

| Check | Command / URL |
| --- | --- |
| API liveness | `GET /health/live` |
| API readiness (Postgres + Redis) | `GET /health/ready` |
| Compose status | `docker compose -f docker-compose.production.yml --env-file .env.production ps` |
| Compose logs | `docker compose -f docker-compose.production.yml --env-file .env.production logs --tail=200 <service>` |
| Local infra (dev) | `pnpm infra:status` / `pnpm infra:health` |

## Failure modes

### Public web unavailable

1. Confirm host/proxy reaches the `web` container (`GET /`).
2. Check `web` logs for boot/build errors.
3. Confirm `NEXT_PUBLIC_API_URL` matches the intended API origin (rebuild required if wrong).
4. If only web fails and API is ready, roll back the web image without touching Postgres.

### API unavailable

1. Hit `/health/live` vs `/health/ready`.
2. Live fail → process crash / bad image; inspect API logs.
3. Ready fail → database or Redis; check those containers and credentials.
4. Do not enable production loopback overrides casually (`PRODUCTION_ALLOW_LOOPBACK`).

### Database connectivity or migration failure

1. Stop rolling new API replicas until migrate succeeds.
2. Confirm `DATABASE_URL` points at the intended production database.
3. Run migrate **once** via the Compose `migrate` profile (`pnpm prod:migrate`).
4. On failure, capture the error, restore from backup only into an isolated `*_restore` target first.

### Redis / BullMQ degradation

1. Confirm Redis health from API readiness.
2. Expect in-flight jobs may be incomplete after Redis restart; authoritative data is PostgreSQL.
3. Restart worker after Redis recovers; watch for duplicate-safe processors (usage/email/privacy).

### AI provider or model outage

1. Confirm server-side credentials exist; health checks must not bill providers.
2. Users should see safe failure UI — not stack traces or prompts in logs.
3. Feature flags / routing (M39/M41) may disable expensive paths; prefer existing controls over hot code edits.
4. Live provider diagnosis is operator-owned; do not paste customer prompts into third-party consoles.

### Unexpected retries or usage spike

1. Inspect usage/admin reporting (aggregate only).
2. Check worker backlog and failed jobs.
3. Confirm metering idempotency; do not “fix” by replaying provider calls blindly.

### Usage metering gap (`ai-usage-metering-gap`)

ORVAYA metering is **fail-open** for the user-facing path: a successful AI response may complete even when durable usage insert and `usage.persist` enqueue both fail. Completeness is logged as `uncertain`.

1. Search structured logs for `ai-usage-metering-gap` (and related persist/enqueue failures). Do not paste prompts or answers into tickets.
2. Confirm Postgres and Redis/queue health (`/health/ready`, worker logs).
3. Prefer recovery via the existing idempotent `usage.persist` path / job retry — do **not** re-invoke paid providers solely to recreate metering.
4. If gaps persist, treat as an operational cost/quota integrity incident; product owner decides whether to keep fail-open or move toward durable outbox/fail-closed policies.
5. Distinguish quota admission (advisory lock + reservations) from completed usage events — they are related but not a single atomic ledger for every feature.

### Quota / entitlement anomalies

1. Verify feature flags and entitlement records for synthetic accounts first.
2. Billing enforcement arrives in M60 — do not invent Stripe-side fixes in M58.

### Authentication / session failures

1. Confirm `BETTER_AUTH_URL`, trusted origins, and cookie settings for the real public origins.
2. Password reset: safe non-enumerating responses are intentional; check notification/email transport separately.
3. Suspected credential exposure → rotate `BETTER_AUTH_SECRET` and related secrets per operator procedure; invalidate sessions.

### Privacy / deletion incident

1. Treat as high severity.
2. Use existing privacy export/deletion admin and user flows; do not hand-edit customer rows.
3. Preserve audit evidence; avoid deleting logs that may be needed for disclosure.

### Failed release or desktop updater issue

1. Confirm feed URL and artifact metadata (`desktop:package:validate-update-metadata`).
2. Unsigned builds must not be published publicly — require Authenticode before distribution.
3. Roll back published artifacts only through the established update feed process.

### Billing / live checkout incident

1. Immediately unset `PADDLE_ALLOW_LIVE_CHECKOUT` and `PADDLE_PRODUCTION_BILLING_APPROVED`; redeploy API.
2. Confirm `GET /api/v1/billing/checkout/config` reports unavailable.
3. Inspect `paddle_webhook_events.processing_status` without pasting raw payloads.
4. Do not rewrite `paddle-billing-validation.json` to force approval.
5. See [m62-cutover-checklist.md](./m62-cutover-checklist.md) rollback notes.

### Backup / restore failure

1. Verify backup file integrity before any restore.
2. Restore **only** into disposable database names (`*_restore`, `*_test`, …) with `--confirm RESTORE`.
3. Never restore over an unidentified production volume as a first step.

## Escalation

| Situation | Actor |
| --- | --- |
| Config typo / container restart | Operator |
| Schema / migration repair | Developer |
| Suspected breach / data leak | Developer + product owner |
| Legal disclosure | Product owner / counsel |
| DNS / TLS / signing cutover | M62 checklist owners |

## Related

- [production-infrastructure.md](../architecture/production-infrastructure.md)
- [launch-readiness.md](../development/launch-readiness.md)
- [m62-cutover-checklist.md](./m62-cutover-checklist.md)
