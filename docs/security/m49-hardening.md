# M49 security hardening

Evidence-based hardening of existing trust boundaries. This does **not** complete M50–M62 (privacy export/deletion, observability platform, production DNS/TLS, Authenticode, Stripe, launch).

## Threat-model scope

| Boundary | Surfaces reviewed |
|----------|-------------------|
| A. Public internet → API/web | Auth, CORS, cookies, OpenAPI, rate limits, CSRF/Origin |
| B. Account → data | Session-derived ownership (no client accountId authz) |
| C. Renderer → main | IPC sender trust, navigation, external links, updater, audio IPC |
| D. App → external | Provider calls, update feeds, email |
| E. Workers / persistence | Job payloads, metering enqueue path |
| F. Admin | Permission-gated admin routes (unchanged model) |
| G. Untrusted content | Resume uploads, release notes, vision payloads |

## Confirmed findings and remediations

| Finding | Severity | Remediation |
|---------|----------|-------------|
| Arbitrary `file:` navigation/IPC trust | High | Restrict to renderer root directory |
| Missing CSP/security headers on web/admin | High (defense-in-depth) | Next.js `headers()` CSP + baseline headers |
| No HTTP rate limits on costly AI/upload routes | High (abuse) | Per-user in-memory limits on vision, language-barrier, resume upload/analyze |
| OpenAPI JSON public when UI disabled | Moderate | Do not register `/documentation/json` when docs disabled |
| Cookie API mutations lack Origin check | Moderate | Cookie CSRF/Origin guard (prod fail-closed if Origin missing) |
| Audio IPC without sender validation | Medium | Same trusted-sender assert as other handlers |
| `window.open` any HTTPS | Medium | Allowlist customer `webOrigin` only |
| Desktop resume IPC unbounded base64 | Medium | Cap aligned with API schema |
| Unauthenticated non-prod `/internal/system/ping` | Moderate (staging) | Token or loopback-only |
| Env name in vision error text | Low | Generic client message |
| Default empty AI quotas | Accepted until M59 | Entitlement framework remains; HTTP rate limits added; billing quotas → later |

## Production prerequisites deferred to M62

- Real domain / DNS / TLS cutover
- Authenticode certificate acquisition and signed update delivery
- Live Stripe configuration
- Optional remote alert webhook

Updater installs remain fail-closed without `DESKTOP_CODE_SIGNING_CONFIGURED` + trusted HTTPS feed (M48).

## Dependency audit note

`pnpm audit --prod` was run during M49 implementation:

| Advisory | Package | Decision |
|----------|---------|----------|
| Nodemailer file/URL access & addressparser DoS | `nodemailer` | Upgraded to `^9.1.1`; SMTP transport sets `disableFileAccess` / `disableUrlAccess`; headers sanitized; no `raw` message option. Remaining advisories accepted pending a later carefully scoped mailer upgrade |
| Tinypool RCE via vitest | `tinypool` (transitive via vitest) | Accepted for now — **dev/test only**, not shipped in API/desktop production runtime |
| PostCSS source map disclosure | `postcss` (transitive via Next.js) | Accepted pending Next.js line upgrade — build-time tool chain; not a direct customer upload path |

A package-manager audit is not complete supply-chain safety. Authenticode / production TLS remain M62.
