# End-to-end QA (M57)

Browser and Electron journeys that exercise the real UI against the local API, isolated `*_test` PostgreSQL, and Redis. Builds on [integration-testing.md](./integration-testing.md) (M56). This is not launch readiness (M58) and does not use live AI, email, or Stripe.

## Prerequisites

- `pnpm infra:up` and `pnpm infra:health`
- Root `.env` from `.env.example` with `BETTER_AUTH_SECRET` set
- Playwright browsers: `pnpm --filter @project/web exec playwright install chromium`
- For desktop E2E (Windows recommended): same Chromium install plus a successful `pnpm --filter @project/desktop build`

## Isolation

| Resource | Behavior |
| --- | --- |
| Database | Playwright global setup runs `pnpm --filter @project/db ensure-test-database` (migrated `*_test` DB). Non-`*_test` targets are refused. |
| Redis | Local Redis only (API queue connect). No `FLUSHALL`. |
| AI | Ordinary web/admin journeys do not call providers. Desktop API sets `E2E_FAKE_ASSISTANCE=1` (non-production) for deterministic fakes. |
| Email | `EMAIL_TRANSPORT=unavailable` / delivery disabled in E2E server env. |
| Artifacts | `test-results/e2e` under each app; screenshots on failure only. |

Auth forms wait for client hydration (`data-hydrated="true"`) before submit is enabled. Next.js **development** CSP includes `'unsafe-eval'` so webpack client bundles can hydrate; production CSP does not.

## Commands

```bash
# Web customer journeys (Playwright)
pnpm web:test:e2e

# Administrator journeys
pnpm admin:test:e2e

# Deterministic browser suite (web + admin)
pnpm test:e2e

# Electron desktop (builds desktop, then Playwright Electron)
pnpm test:e2e:desktop
```

Focused examples:

```bash
pnpm --filter @project/web exec playwright test e2e/auth-session.spec.ts
pnpm --filter @project/admin exec playwright test e2e/admin-access.spec.ts
```

Default ports (override with env):

| Suite | Web/UI | API |
| --- | --- | --- |
| Web | `WEB_E2E_PORT` 3010 | `API_E2E_PORT` 3011 |
| Admin | `ADMIN_E2E_PORT` 3020 | `API_E2E_PORT` 3021 |
| Desktop | Electron window | `API_E2E_PORT` 3031 |

## Journey inventory (automated)

| Surface | Spec | What it proves |
| --- | --- | --- |
| Web | `account-portal.spec.ts` | Register, profile save, workspaces/sessions/devices, logout, API 401, account isolation, invalid login |
| Web | `auth-session.spec.ts` | Login after register, protected redirects, change password, forgot-password request (no inbox link) |
| Web | `preferences-privacy.spec.ts` | Analytics consent toggle persistence, professional profile save, privacy export request UI, usage page |
| Web | `marketing-responsive.spec.ts` | Marketing home load, narrow-viewport account nav |
| Admin | `admin-access.spec.ts` | Super-admin login + users search, non-admin access denied, anonymous redirect |
| Desktop | `desktop-auth.spec.ts` | Electron launch, API sign-in, shell + settings, sign-out |

## Not covered by default automation

- Live OpenAI / realtime microphone / OS screen picker (use M56 fakes + manual smoke)
- Password-reset email link extraction (`EMAIL_TRANSPORT=memory` needs a link oracle)
- Packaged NSIS installer / Authenticode (M62)
- Billing / Stripe (M59+)
- Full browser matrix beyond Chromium

## CI

GitHub Actions runs `pnpm test:e2e` (web + admin) after unit/integration when Postgres/Redis services are available. Desktop Electron E2E is Windows-oriented and is not part of the default Ubuntu CI job; run `pnpm test:e2e:desktop` locally on Windows.
