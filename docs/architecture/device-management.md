# Device management

## Device table

`devices` stores registered client installations for a user:

| Column                      | Notes                              |
| --------------------------- | ---------------------------------- |
| `id`                        | Server-generated UUID              |
| `user_id`                   | FK to `users.id`                   |
| `client_instance_id`        | Client-generated installation UUID |
| `name`                      | Bounded descriptive name           |
| `platform`                  | `WINDOWS` \| `MACOS` \| `LINUX`    |
| `app_version`               | Optional bounded version string    |
| `created_at` / `updated_at` | UTC timestamps                     |
| `last_seen_at`              | Updated by heartbeat               |
| `revoked_at`                | Null means active                  |

There are no passwords, session tokens, API keys, or license secrets on this table.

## Installation identity

`client_instance_id` identifies an installation. It is **not**:

- an authentication secret
- a hardware fingerprint
- proof of authorization

Authentication remains the M6 Better Auth session.

## Registration

`POST /api/v1/devices` registers or refreshes a device for the authenticated user.

Uniqueness `(user_id, client_instance_id)` makes retries idempotent. Revoked installations are not silently reactivated; the client must use a new installation UUID.

## Metadata, heartbeat, revocation

- `PATCH /api/v1/devices/:deviceId` updates allowlisted metadata (`name`)
- `POST /api/v1/devices/:deviceId/heartbeat` updates `last_seen_at` and optional `app_version`
- `POST /api/v1/devices/:deviceId/revoke` sets `revoked_at` (idempotent)

Foreign and unknown device IDs return the same not-found response.

## Devices vs sessions

M7 creates both a device registry and session-management APIs. Browser sessions are not automatically bound to devices.

Revoking a device does **not** revoke unbound browser sessions. Future Electron authentication must associate sessions with registered devices before device revocation can enforce desktop access.

## Licensing

Device registration is not licensing. M7 does not enforce paid device limits, plans, or license keys.
