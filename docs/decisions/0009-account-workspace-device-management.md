# 0009 — Account, personal workspace ownership, and device registry

## Status

Accepted

## Context

M6 established Better Auth as the authoritative identity and session system. Customers still needed:

- Safe account/profile APIs
- A reliable personal workspace for every onboarded user
- Session listing/revocation without exposing tokens
- A device registry ready for future Electron authentication

Payment, licensing, team invitations, and desktop auth UI remain out of scope.

## Decision

1. **Personal workspace ownership** is represented by `workspaces.personal_owner_user_id` with a partial unique index for active PERSONAL workspaces. OWNER membership remains in `workspace_members`.
2. **Idempotent provisioning** is implemented by `ensurePersonalWorkspaceForUser`, invoked after user creation and again during authenticated account/workspace retrieval for recovery.
3. **Device registry** lives in PostgreSQL (`devices`) behind Fastify APIs. Ownership is always derived from the authenticated session.
4. **Client installation UUID** (`client_instance_id`) identifies an install per user. It is not an authentication secret and is not a hardware fingerprint.
5. **Device registration is not licensing.** No plan quotas, license keys, or paid-device enforcement are introduced in M7.

## Consequences

- Concurrent provisioning and device registration are protected by database uniqueness plus transactional create paths.
- Signup and workspace creation are not a single cross-framework transaction; reconciliation repairs transient provisioning failures.
- Device revocation is distinct from session revocation until a later Electron milestone binds them.
- Team management and billing remain separate milestones.
