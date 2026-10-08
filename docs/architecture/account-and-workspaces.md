# Account and workspaces

## Account profile model

Authenticated customers are represented by the shared `users` table. Profile APIs return a **safe projection**:

- `id`
- `email`
- `displayName`
- `avatarUrl`
- `emailVerified`
- `createdAt`

Password hashes, soft-delete timestamps, account status internals, and authentication provider records are never returned.

Identity for every account route comes from the verified M6 Better Auth session. Client-supplied user IDs never establish ownership.

## Personal workspace invariant

Every active, fully onboarded customer must have:

1. Exactly one `PERSONAL` workspace with `personal_owner_user_id` set to that user
2. Exactly one `OWNER` membership for that user in that workspace

PostgreSQL enforces uniqueness with a partial unique index on `personal_owner_user_id` for active personal workspaces.

## Ownership model

| Concept                          | Meaning                                                                  |
| -------------------------------- | ------------------------------------------------------------------------ |
| `personal_owner_user_id`         | Canonical link from a personal workspace to its owner user               |
| `workspace_members.role = OWNER` | Membership role inside a workspace                                       |
| Platform admin                   | Not represented by workspace OWNER; deferred to a future admin milestone |

Team workspaces may exist later without `personal_owner_user_id`. Personal workspaces must keep the ownership field set.

## Membership structure

`workspace_members` remains the access table for workspace-scoped operations. Helpers:

- `getWorkspaceMembership(userId, workspaceId)`
- `requireWorkspaceMembership(userId, workspaceId)`

Unknown and unauthorized workspace references share the same not-found behavior.

## Provisioning lifecycle

1. Better Auth creates the user identity.
2. A `databaseHooks.user.create.after` callback calls `ensurePersonalWorkspaceForUser`.
3. User creation and workspace provisioning are **not** one atomic transaction across Better Auth + application tables.
4. If provisioning fails after identity commit, the user remains; `/api/v1/me` and `/api/v1/me/workspaces` reconcile by calling the same idempotent service.

## Transaction boundaries

Workspace + OWNER membership creation runs inside `@project/db` `withTransaction`. Either both rows commit or neither newly created row remains.

Concurrent callers that lose a uniqueness race re-read the winning workspace and return it.

## Access checks

Workspace-scoped product features must:

1. Resolve the authenticated user from the session
2. Verify the user is active and not soft-deleted
3. Verify membership before reading or writing workspace data

## Future team-management boundary

Invitations, role administration, ownership transfer, company onboarding, and workspace deletion/renaming are out of scope for M7.
