/** ENTITLEMENTS domain boundary (M38). Feature flags remain M39; billing/payments remain M59–M61. */
export const ENTITLEMENTS_MODULE = 'entitlements' as const;

export { QuotaAdmissionService } from './quota-admission-service.js';
export { createEntitledTextModelProvider } from './create-entitled-provider.js';
export { createQuotaAdmissionService } from './create-quota-admission.js';
export { registerEntitlementRoutes } from './entitlement-routes.js';
