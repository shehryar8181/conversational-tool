# Web development

## Prerequisites

```powershell
Copy-Item .env.example .env
# Set BETTER_AUTH_SECRET and keep localhost API URLs
pnpm install
pnpm infra:up
pnpm infra:health
pnpm db:migrate
pnpm redis:health
```

Required public env:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
BETTER_AUTH_URL=http://localhost:3001
AUTH_TRUSTED_ORIGINS=http://localhost:3000,http://localhost:3002
API_CORS_ORIGINS=http://localhost:3000,http://localhost:3002
```

## Start services

```powershell
pnpm --filter @project/api dev
pnpm --filter @project/web dev
```

Web: http://localhost:3000  
API: http://localhost:3001

## Tests

```powershell
pnpm --filter @project/web test
pnpm --filter @project/web test:e2e
# or from the monorepo root:
pnpm web:test:e2e
pnpm test:e2e
```

Playwright expects Docker Postgres/Redis, a `*_test` database (`DATABASE_TEST_URL`), Chromium installed (`playwright install chromium`), and a valid `BETTER_AUTH_SECRET` in `.env`. Details: [end-to-end-qa.md](./end-to-end-qa.md).

## Cookie / CORS troubleshooting

| Symptom               | Check                                                                      |
| --------------------- | -------------------------------------------------------------------------- |
| Session not sticking  | Use `localhost` for both web and `NEXT_PUBLIC_API_URL` / `BETTER_AUTH_URL` |
| CORS errors           | Ensure `API_CORS_ORIGINS` includes `http://localhost:3000`                 |
| Trusted origin errors | Ensure `AUTH_TRUSTED_ORIGINS` includes the web origin                      |
| 401 on `/api/v1/me`   | Confirm cookies are sent (`credentials: 'include'`) and user is ACTIVE     |

Never log cookies, passwords, or reset tokens while debugging.
