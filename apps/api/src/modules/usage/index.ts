/** USAGE domain boundary: metering (M37). Quotas/entitlements remain M38+. */
export const USAGE_MODULE = 'usage' as const;
export { UsageMeteringService } from './usage-metering-service.js';
export { createMeteredTextProvider } from './create-metered-provider.js';
export { registerUsageRoutes, registerAdminUsageRoutes } from './usage-routes.js';
