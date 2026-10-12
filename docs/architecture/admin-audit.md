# Admin audit logging

## Purpose

`admin_audit_logs` records privileged administrative events for later security review. It is not a general application event bus, SIEM, or observability platform.

## Schema (conceptual)

| Field           | Notes                                    |
| --------------- | ---------------------------------------- |
| `actor_user_id` | Nullable for system/bootstrap operations |
| `action`        | Controlled dotted identifier             |
| `target_type`   | `admin_user`, `system`, `user`, `prompt`, `routing_policy` |
| `target_id`     | Optional UUID (prompt version id when applicable) |
| `request_id`    | Correlation when available               |
| `metadata`      | Allowlisted JSON; secrets stripped       |
| `created_at`    | UTC                                      |

## Integrity guarantees

- Application-level **append-only**: no ordinary update/delete APIs.
- Not cryptographically tamper-evident against privileged database operators.
- Bootstrap grant + bootstrap audit share one transaction.
- Access-denial writes are best-effort; failures must not recurse or claim durability.
- Privileged mutations (M40–M42) record audit after successful mutation; a failed audit insert must not be presented as a durable audited success.

## Implemented actions

### Access / bootstrap (M9)

- `admin.bootstrap.completed`
- `admin.access.denied`
- `admin.authorization.failure`
- `admin.role.granted` (reserved naming)

### Account administration (M42)

- `admin.user.status.changed`
- `admin.user.sessions.revoked`
- `admin.user.device.revoked`

### Prompt management (M40 / M44)

- `admin.prompt.draft.saved` (metadata: promptKey, versionNumber, contentLength — never content)
- `admin.prompt.version.published`
- `admin.prompt.version.rolled_back`
- `admin.prompt.default.restored`

### Model routing (M41 / M44)

- `admin.model_routing.override.published` (operation, revision, primaryModelId — no secrets)
- `admin.model_routing.override.restored`

### Support (M44)

- `admin.support.diagnostics.viewed`

## Not observable

- Customer sign-in failure history (no dedicated event table; rate-limit counters only).
- Feature-flag mutations (env/config only; no admin mutation API).
- Failed metering writes with no durable recovery.
- Routine M43 analytics chart refreshes (not audited).

## Query API / UI (M44)

- `GET /admin/audit/events` and `GET /admin/audit/events/:eventId` require `audit:read`.
- Admin UI: `/admin/audit`.
- Support diagnostics: `GET /admin/support/users/:userId` requires `support:read`; UI at `/admin/support/:userId`.

Never store passwords, session tokens, cookies, secrets, raw request bodies, prompts, transcripts, or resumes.
