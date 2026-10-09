# 0015 — Authenticated realtime protocol

## Status

Accepted

## Context

M12 authenticated the Electron app through Better Auth cookies in a main-process session partition. Later milestones need a bidirectional channel for live assistance, but audio/AI features are not ready. The monorepo already had a placeholder `@project/realtime` package.

## Decision

1. Use **WebSocket** at `/api/v1/realtime` on the existing Fastify API with `@fastify/websocket`.
2. Make `@project/realtime` the single source of truth for the versioned JSON protocol (`protocolVersion: 1`).
3. Authenticate upgrades with Better Auth session cookies + `AUTH_TRUSTED_ORIGINS`; desktop connects from the **main process** with the M12 cookie jar and `DESKTOP_AUTH_ORIGIN`.
4. Keep connection state **in memory** with per-user/global limits, heartbeat timeout, message rate limits, and periodic session-row rechecks.
5. Expose only typed realtime status/control IPC to the renderer; never cookies or raw sockets.

## Consequences

- Future audio/AI features can add message types under a new protocol version without changing auth transport.
- Packaged builds must use `wss:` against configured HTTPS API origins.
- Redis pub/sub and cross-user messaging remain deferred.
