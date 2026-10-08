# Redis (local development)

Authoritative Compose definition: repository root `docker-compose.yml`.

- Image: `redis:7.4.2-alpine` (pinned)
- Host port: `6379` (override with `REDIS_PORT`)
- Volume: `redis-data` → `/data`
- Network: `saas-local`
- Persistence: AOF enabled for local development durability checks
- Application queues/clients: **M4** (not this milestone)

Local Redis is development infrastructure only. Production Redis security is configured later. Do not treat local settings as production-ready authentication.
