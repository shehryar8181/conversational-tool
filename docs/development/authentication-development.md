# Authentication development (M6)

## Local setup

```powershell
pnpm install
Copy-Item .env.example .env
# Generate a secret (do not commit it):
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# Paste into BETTER_AUTH_SECRET in .env

pnpm infra:up
pnpm infra:health
pnpm db:check
pnpm db:migrate
pnpm redis:health
pnpm dev
```

No Google/Microsoft credentials, live email account, Stripe, or AI keys are required for local auth.

## Environment variables

| Variable                          | Purpose                                             |
| --------------------------------- | --------------------------------------------------- |
| `BETTER_AUTH_SECRET`              | ≥32 char high-entropy secret (required)             |
| `BETTER_AUTH_URL`                 | Auth base URL (default `http://127.0.0.1:3001`)     |
| `AUTH_TRUSTED_ORIGINS`            | Comma-separated browser origins                     |
| `AUTH_SESSION_LIFETIME_SECONDS`   | Default 604800 (7d)                                 |
| `AUTH_SESSION_UPDATE_AGE_SECONDS` | Default 86400 (1d)                                  |
| `AUTH_REQUIRE_EMAIL_VERIFICATION` | `false` in local dev; required `true` in production |
| `AUTH_EMAIL_DELIVERY_ENABLED`     | `false` locally; required `true` in production      |
| `AUTH_RATE_LIMIT_ENABLED`         | Keep `true`                                         |

## Manual smoke flow (HTTP)

Base path: `/api/v1/auth`

1. **Register**

```http
POST /api/v1/auth/sign-up/email
Content-Type: application/json
Origin: http://localhost:3000

{"name":"Dev User","email":"dev@example.com","password":"local-dev-password"}
```

2. **Sign in**

```http
POST /api/v1/auth/sign-in/email
```

Capture `Set-Cookie` from the response.

3. **Current session / protected probe**

```http
GET /api/v1/auth/get-session
Cookie: <session cookie>

GET /api/v1/auth-probe/me
Cookie: <session cookie>
```

4. **Sign out**

```http
POST /api/v1/auth/sign-out
Cookie: <session cookie>
```

## Email-dependent flows

Locally, password-reset / verification delivery uses the unavailable sender unless tests inject `FakeEmailSender` or `EMAIL_TRANSPORT` is configured (see [notifications-email.md](./notifications-email.md)). Do not expect a real inbox by default. If delivery is enabled without a provider, the API returns a safe unavailable error — it does not claim the email was sent. Canonical templates and durable delivery intents are owned by M47 (`@project/notifications`).

## Running auth tests

```powershell
pnpm --filter @project/auth test
pnpm --filter @project/db test
pnpm --filter @project/api test
```

Auth API tests exercise: HTTP → Fastify adapter → Better Auth → Drizzle → PostgreSQL → cookies.

## Common errors

| Symptom                          | Check                                                      |
| -------------------------------- | ---------------------------------------------------------- |
| `BETTER_AUTH_SECRET is required` | Set secret in `.env` (≥32 chars)                           |
| Migration missing auth tables    | `pnpm db:migrate`                                          |
| 403 on sign-in from browser      | Origin listed in `AUTH_TRUSTED_ORIGINS` / CORS             |
| 429 on auth endpoints            | Expected rate limit; wait for window or use test overrides |
| Password reset “unavailable”     | Normal when `AUTH_EMAIL_DELIVERY_ENABLED=false`            |

## Rate-limit troubleshooting

- Limits are DB-backed (`auth_rate_limits`)
- Tests use short windows via `authConfig` overrides
- Do not disable rate limiting to “fix” production issues

## Safe log inspection

Logs redact cookies, passwords, and secrets. Never enable raw auth body logging. Never paste verification/reset URLs into tickets or chat.
