# Customer web application

## Responsibilities

`apps/web` is the customer-facing Next.js App Router application. It provides account onboarding and management UI. It is a **client** of the Fastify API and Better Auth backend — not a second authentication server.

## Architecture

```text
Browser (apps/web)
  -> Better Auth React client  -> Fastify /api/v1/auth/*
  -> Typed API client          -> Fastify /api/v1/me|devices|...
       -> @project/auth + domain services
       -> @project/db
       -> PostgreSQL
```

## Route structure

Public:

- `/` application entry
- `/login`
- `/register`
- `/forgot-password`
- `/reset-password`
- `/verify-email`

Protected (client session guard + server API enforcement):

- `/app`
- `/app/account`
- `/app/workspaces`
- `/app/devices`
- `/app/sessions`

## Better Auth client boundary

One React client is configured with:

- `baseURL`: `NEXT_PUBLIC_API_URL` (API origin only)
- `basePath`: `/api/v1/auth`
- `credentials: 'include'`

The web app never instantiates Better Auth server, never imports `@project/db`, and never reads `BETTER_AUTH_SECRET`.

## API client boundary

Feature services call a centralized API client for account/workspace/device/session endpoints. Ownership always comes from the authenticated cookie session validated by Fastify.

## Cross-origin cookies

Development uses `http://localhost:3000` (web) and `http://localhost:3001` (API). Prefer **localhost** for both so SameSite=Lax cookies are treated as same-site. Mixing `localhost` and `127.0.0.1` breaks session cookies.

## Private data caching

Protected application routes use `dynamic = 'force-dynamic'` on the application layout and client-side data loading. Authenticated account payloads are not prerendered as public static HTML.

## Future marketing boundary

The root page is an application entry point only. Full marketing/SEO pages are deferred.
