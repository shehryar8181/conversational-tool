# API documentation

M1 exposes a single health endpoint used to prove the Fastify foundation.

## `GET /health`

Returns service liveness metadata.

```json
{
  "status": "ok",
  "service": "api",
  "environment": "development"
}
```

Domain endpoints for auth, users, devices, sessions, realtime, AI, profiles, usage, billing, and admin will be documented as they are implemented.
