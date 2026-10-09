# Admin audit logging

## Purpose

`admin_audit_logs` records privileged administrative events for later security review. It is not a general application event bus.

## Schema (conceptual)

| Field           | Notes                                    |
| --------------- | ---------------------------------------- |
| `actor_user_id` | Nullable for system/bootstrap operations |
| `action`        | Dotted lowercase identifier              |
| `target_type`   | Structured category (`admin_user`, etc.) |
| `target_id`     | Optional UUID                            |
| `request_id`    | Correlation when available               |
| `metadata`      | Allowlisted JSON; secrets stripped       |
| `created_at`    | UTC                                      |

## Implemented actions (M9)

- `admin.bootstrap.completed`
- `admin.access.denied`
- `admin.authorization.failure`
- `admin.role.granted` (reserved naming; bootstrap uses `admin.bootstrap.completed`)

Future examples (not implemented): `admin.user.status_changed`, `admin.device.revoked`, `admin.subscription.updated`.

## Failure policy

- Bootstrap grant + bootstrap audit share one transaction: both commit or both roll back.
- Access-denial audit writes are best-effort; failures must not recurse or claim durability.
- Never store passwords, session tokens, cookies, secrets, or raw request bodies.

## Query UI

No audit explorer API or admin UI in M9. Later milestones will add authorized read access.
