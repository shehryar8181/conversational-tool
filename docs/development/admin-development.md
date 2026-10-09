# Admin development

## Prerequisites

1. Docker infrastructure: `pnpm infra:up` then `pnpm infra:health`
2. Migrations: `pnpm db:migrate`
3. API running: `pnpm --filter @project/api dev`
4. Configure trusted origins / CORS to include `http://localhost:3002` (already in `.env.example`)

## Create an eligible account

Register through the customer web app or Better Auth sign-up against the API. The bootstrap command does **not** create customer accounts or passwords.

## Bootstrap the first administrator

```powershell
# Development when email verification is unavailable:
pnpm admin:bootstrap -- --email you@example.com --confirm --allow-unverified

# Production-style (verified email required):
pnpm admin:bootstrap -- --email you@example.com --confirm
```

Rules:

- Requires `--confirm`
- Succeeds only when no `admin_users` rows exist
- Concurrent attempts are serialized with a PostgreSQL advisory lock
- `--allow-unverified` is rejected when `NODE_ENV=production`

## Run the admin app

```powershell
# Root .env must include:
# NEXT_PUBLIC_API_URL=http://localhost:3001
# AUTH_TRUSTED_ORIGINS / API_CORS_ORIGINS include http://localhost:3002

pnpm --filter @project/admin dev
```

Open `http://localhost:3002/login`.

## Verify access

| Actor                        | Expected                          |
| ---------------------------- | --------------------------------- |
| Anonymous                    | `/admin` → login                  |
| Authenticated non-admin      | `/admin` → access denied; API 403 |
| Bootstrapped / granted admin | `/admin` shows role + permissions |
| Suspended admin grant        | API 403                           |

## Tests

```powershell
pnpm --filter @project/db test
pnpm --filter @project/api test
pnpm --filter @project/admin test
```

Bootstrap and authorization tests use `DATABASE_TEST_URL` / `*_test` only.

## Troubleshooting cookies / CORS

- Prefer `localhost` (not `127.0.0.1`) for web, admin, and `BETTER_AUTH_URL`
- Ensure `AUTH_TRUSTED_ORIGINS` and `API_CORS_ORIGINS` list `http://localhost:3002`
- Do not weaken trusted-origin checks to “fix” cookie issues

## Suspend an admin (maintenance)

There is no public promote/suspend UI in M9. Integration tests update `admin_users.status` through repositories. Production lifecycle UI arrives in a later milestone.
