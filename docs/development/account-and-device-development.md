# Account and device development

## Prerequisites

```powershell
Copy-Item .env.example .env
pnpm install
pnpm infra:up
pnpm infra:health
pnpm db:check
pnpm db:migrate
pnpm redis:health
```

## Migrations

Schema changes for devices and personal workspace ownership:

```powershell
pnpm db:generate
pnpm db:migrate
```

Migration `0002` adds `devices`, `personal_owner_user_id`, uniqueness, and a safe ownership backfill. Ambiguous PERSONAL workspaces with zero/multiple OWNER memberships fail the migration with a remediation message.

## Account API

| Method   | Path                                | Purpose                            |
| -------- | ----------------------------------- | ---------------------------------- |
| `GET`    | `/api/v1/me`                        | Profile + workspace reconciliation |
| `PATCH`  | `/api/v1/me`                        | Update `displayName` / `avatarUrl` |
| `GET`    | `/api/v1/me/workspaces`             | Membership listing                 |
| `GET`    | `/api/v1/me/sessions`               | Safe session listing               |
| `DELETE` | `/api/v1/me/sessions/:sessionId`    | Revoke one owned session           |
| `POST`   | `/api/v1/me/sessions/revoke-others` | Keep current session only          |

All require an authenticated session cookie from `/api/v1/auth`.

## Device API

| Method  | Path                                  | Purpose                       |
| ------- | ------------------------------------- | ----------------------------- |
| `GET`   | `/api/v1/devices`                     | List owned devices            |
| `POST`  | `/api/v1/devices`                     | Register / idempotent refresh |
| `PATCH` | `/api/v1/devices/:deviceId`           | Rename                        |
| `POST`  | `/api/v1/devices/:deviceId/heartbeat` | Check-in                      |
| `POST`  | `/api/v1/devices/:deviceId/revoke`    | Soft-revoke                   |

Example registration body:

```json
{
  "clientInstanceId": "11111111-1111-4111-8111-111111111111",
  "name": "Work Laptop",
  "platform": "WINDOWS",
  "appVersion": "1.0.0"
}
```

## Workspace reconciliation

If signup-time provisioning fails, call `GET /api/v1/me` or `GET /api/v1/me/workspaces` while authenticated. Both invoke `ensurePersonalWorkspaceForUser`.

## Tests

```powershell
pnpm --filter @project/db test
pnpm --filter @project/api test
pnpm test
```

Critical concurrency and uniqueness tests run against real PostgreSQL.

## Troubleshooting

| Symptom                    | Check                                                               |
| -------------------------- | ------------------------------------------------------------------- |
| `401` on `/me`             | Session cookie missing/expired; account disabled/deleted            |
| `409` on device register   | Installation previously revoked — generate a new `clientInstanceId` |
| Missing personal workspace | Hit `/api/v1/me`; inspect `workspaces.personal_owner_user_id`       |
| Migration backfill failure | Remediate PERSONAL workspaces with ambiguous OWNER memberships      |
