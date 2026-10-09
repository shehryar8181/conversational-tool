# Admin authorization

## Responsibilities

`apps/admin` is the internal operator application. It reuses the canonical Better Auth identity from M6 and adds a separate **administrative authorization registry** (`admin_users`) so ordinary customers are never platform administrators.

## Access decision

```text
valid Better Auth session
  + ACTIVE non-deleted user
  + ACTIVE admin_users grant
  + sufficient permission
  = authorized administrative request
```

A customer workspace `OWNER` role is unrelated to platform admin roles.

## Roles

| Role          | Intent                                              |
| ------------- | --------------------------------------------------- |
| `SUPER_ADMIN` | Full defined admin permissions; rare assignment     |
| `ADMIN`       | General platform management (future modules)        |
| `SUPPORT`     | Limited support/diagnostic access (least privilege) |
| `ANALYST`     | Read-oriented analytics access (least privilege)    |

Permissions are derived from a centralized map in `apps/api/src/modules/admin/permissions.ts`. Route handlers must not scatter `role === 'SUPER_ADMIN'` checks.

M9 enforces `admin:access` for `GET /api/v1/admin/me`. Additional permission identifiers are reserved for future modules and are not operational endpoints yet.

## Backend flow

1. Verify Better Auth session (`requireAuthSession`).
2. Load the user; require `ACTIVE` and not soft-deleted.
3. Load `admin_users` for that user; require `ACTIVE`.
4. Resolve permissions from the role map.
5. Attach a minimal `AdminPrincipal` to the request.

Client-supplied roles, user IDs, or permission arrays are ignored.

## Client protection

Admin route guards and shells are UX only. Every admin API request re-checks authorization against PostgreSQL.

## Bootstrap

Initial `SUPER_ADMIN` grants are created only through:

```bash
pnpm admin:bootstrap -- --email existing@example.com --confirm
```

See [admin-development.md](../development/admin-development.md).

## Future modules

User management, billing, analytics, prompts, feature flags, and audit explorers will check explicit permissions against this same model.
