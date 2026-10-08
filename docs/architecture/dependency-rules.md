# Dependency rules

## Allowed direction

```text
apps/*
  ↓
packages/*
```

Applications may depend on shared packages.

Shared packages must **not** depend on applications.

## Examples

Allowed:

- `apps/api` → `@project/types`
- `apps/api` → `@project/validation`
- `apps/api` → `@project/config`
- `apps/api` → `@project/db`
- `apps/worker` → `@project/db` (future)
- `apps/web` → `@project/ui`
- `@project/db` → `@project/config`
- `@project/db` → `@project/types`

Not allowed:

- `@project/types` → `apps/api`
- `@project/types` → `@project/db`
- `@project/ui` → `@project/db`
- `@project/ui` → `apps/admin`
- `@project/ai` → `apps/desktop`
- `@project/db` → `apps/api`

## Package-to-package rules

- Prefer depending on lower-level contracts (`@project/types`) from higher-level packages.
- Avoid circular dependencies among shared packages.
- `@project/types` must remain free of infrastructure and framework imports.
- Only `@project/config` (and app-local config modules that call it) may read `process.env`.
- Web/admin/desktop must not connect directly to PostgreSQL.

## Enforcement

Architecture tests under `tests/architecture` verify:

- required apps/packages exist
- packages do not depend on apps
- no circular shared-package dependency graph
- forbidden lockfiles are absent
