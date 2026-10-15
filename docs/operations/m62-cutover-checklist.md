# M62 final production cutover checklist

**Do not execute this checklist during M58–M61.** It documents deferred cutover work only.

## Explicitly deferred until M62

- [ ] Real production domain registration and DNS records
- [ ] Final public DNS routing / traffic cutover
- [ ] Final production TLS certificate provisioning and activation
- [ ] Authenticode certificate acquisition and release signing
- [ ] Live Paddle configuration after M61 `productionBillingApproved=true` (`PADDLE_ALLOW_LIVE_CHECKOUT=1`, live notification destination, verified domain)
- [ ] Optional remote alert-webhook configuration
- [ ] Final public production launch announcement / traffic

## Preconditions (must already be true)

- [ ] M58 readiness gate `pnpm release:validate:full` PASS on the release candidate
- [ ] M59–M61 billing integration and production billing validation complete
- [ ] Operator `.env.production` filled; `pnpm prod:config:check` PASS against real secrets
- [ ] Backup of production Postgres taken and verified offline
- [ ] Desktop update feed URL points at the real HTTPS origin (not `example.invalid`)
- [ ] Legal privacy policy / terms published and linked (human approval)

## Cutover sequence (outline)

1. Freeze merges on the release branch; tag the RC commit.
2. Take Postgres backup; store off-host per operator policy.
3. Apply migrations once (`pnpm prod:migrate`).
4. Roll API + worker, then web + admin images.
5. Verify `/health/ready`, marketing home, login, admin access-denied path.
6. Activate edge TLS / DNS only after health verification.
7. Publish signed desktop artifacts to the update feed.
8. Enable remote alerts if configured.
9. Monitor error rates and usage; keep rollback images ready.

## Rollback notes

- Prefer image rollback before schema changes.
- Schema rollback is not automatic — plan forward fixes.
- DNS/TLS rollback may leave residual client caches; document TTL assumptions.
