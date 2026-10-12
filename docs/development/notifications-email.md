# Notifications and email delivery (M47)

## What this milestone provides

- Canonical `@project/notifications` service with a typed notification catalog
- SMTP or in-memory email transports (never a silent fake “delivered” result)
- Durable `notification_deliveries` outbox rows + BullMQ `notification.email.deliver` retries
- Integration with Better Auth verification and password-reset callbacks

## Environment

| Variable | Purpose |
| --- | --- |
| `EMAIL_TRANSPORT` | `unavailable` (default), `smtp`, or `memory` (non-production only) |
| `EMAIL_FROM` | Required for `smtp` — approved sender identity |
| `EMAIL_SMTP_URL` | Optional SMTP connection URL |
| `EMAIL_SMTP_HOST` / `PORT` / `USER` / `PASSWORD` / `SECURE` | SMTP settings when URL is unset |
| `EMAIL_ALLOWED_LINK_ORIGINS` | Optional comma-separated origins allowed in action links |
| `EMAIL_MAX_ATTEMPTS` | Bounded delivery attempts (default 5) |
| `EMAIL_RETRY_BACKOFF_MS` | Backoff before queue retry (default 2000) |
| `AUTH_EMAIL_DELIVERY_ENABLED` | Must be `true` for auth to invoke delivery |
| `AUTH_REQUIRE_EMAIL_VERIFICATION` | Existing M6 flag |

Link origins also inherit `AUTH_TRUSTED_ORIGINS`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, and `DESKTOP_WEB_URL` when set.

## Local development

Default `.env.example` keeps email delivery off (`AUTH_EMAIL_DELIVERY_ENABLED=false`, `EMAIL_TRANSPORT=unavailable`). Password-reset / verification requests fail safely with “email unavailable”.

To exercise the pipeline without a real mailbox:

```env
AUTH_EMAIL_DELIVERY_ENABLED=true
AUTH_REQUIRE_EMAIL_VERIFICATION=true
EMAIL_TRANSPORT=memory
EMAIL_FROM=noreply@localhost
```

`memory` accepts messages in-process and records `provider_accepted`. It does **not** prove a recipient mailbox received mail.

For SMTP:

```env
EMAIL_TRANSPORT=smtp
EMAIL_FROM=Interview AI Assistant <noreply@your-domain.example>
EMAIL_SMTP_HOST=smtp.example.com
EMAIL_SMTP_PORT=587
EMAIL_SMTP_USER=...
EMAIL_SMTP_PASSWORD=...
```

## Delivery semantics

| State | Meaning |
| --- | --- |
| `pending` / `processing` / `queued` | Durable intent exists; not provider-accepted |
| `provider_accepted` | Transport accepted the message (SMTP accepted / memory recorded) |
| `failed` / `exhausted` | Permanent or retry-budget failure |
| `cancelled` | Reserved |

There is **no** `delivered` state unless a verified provider delivery confirmation exists. M47 does not implement provider webhooks.

Idempotency: unique `idempotency_key` on `notification_deliveries`. Queue job payload is `{ deliveryId }` only (no tokens). Retries re-send email only — they do not regenerate auth tokens or mutate accounts.

## Supported notification types

- `email_verification` (essential transactional)
- `password_reset` (essential transactional)

No marketing/newsletter preferences were added. Essential security messages cannot be preference-suppressed.

## Operations checklist

1. `pnpm db:migrate` (creates `notification_deliveries`)
2. Configure `EMAIL_*` + enable `AUTH_EMAIL_DELIVERY_ENABLED` when ready
3. Run API + worker (`pnpm --filter @project/api dev`, `pnpm --filter @project/worker dev`)
