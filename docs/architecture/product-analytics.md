# Product analytics (M52)

First-party, privacy-conscious product adoption analytics. Distinct from:

| Milestone | Concern |
| --- | --- |
| M37 | AI usage metering (tokens, provider attempts, cost inputs) |
| M43 | Administrator AI/usage analytics dashboards |
| M51 | Operational observability and error tracking |

No third-party analytics vendor is required or configured.

## Consent

- Preference: `users.product_analytics_enabled` (default **false**).
- API: `GET/PATCH /api/v1/me/privacy/analytics`
- UI: web Account → Preferences; desktop Settings → Product analytics
- Server re-checks consent on every ingest. Unknown/disabled consent fails closed.
- Disabling stops future collection; it does not delete historical events (use M50 account deletion).

## Event taxonomy

Allowlisted names only (`packages/validation` `product-analytics.ts`):

| Event | Producer | Meaning |
| --- | --- | --- |
| `desktop_app_connected` | Server (new device registration) | Desktop installation successfully registered to the account |
| `product_session_started` | Desktop client | M30 conversation session became active |
| `product_session_completed` | Desktop client | M30 session ended/reset after being active |
| `feature_first_used` | Server | First allowlisted feature use for that user+feature |
| `feature_used` | Server | Successful assistance / screen / language-barrier / resume outcome |
| `preferences_category_updated` | Server (consent toggle) | Product analytics preference changed |

Feature enum values map to implemented capabilities (behavioral, technical, system design, coding, debugging, screen, multilingual, language barrier, meeting, client/business, resume/profile). Events never include prompts, transcripts, screenshots, resumes, emails, or free text.

## Ingestion

- `POST /api/v1/me/product-analytics/events` — authenticated, rate-limited, body ≤ 32 KiB, max 20 events
- Idempotent on `event_id` (UUID primary key)
- Disabled consent → events discarded (`discarded` count), not stored

## Storage and lifecycle

- Table: `product_analytics_events`
- Retention: 365 days via M50 retention cleanup
- Account purge deletes all user-linked analytics rows
- Preference column reset to `false` on purge

## Admin reporting

- `GET /api/v1/admin/product-analytics/summary` — requires `analytics:read`
- Aggregate metrics only (event volume, active consenting users, breakdowns, daily series)
- Surface/feature breakdowns suppressed when active users &lt; 5
- Admin UI: `/admin/product-analytics`

## Local validation

1. Migrate DB (`pnpm --filter @project/db db:migrate` or repo equivalent).
2. Sign in, enable product analytics in Preferences.
3. Register a desktop device or use desktop flows with consent on.
4. Confirm rows in `product_analytics_events` and admin Product analytics page.
5. Disable consent and confirm further ingest returns discarded / no new rows.
