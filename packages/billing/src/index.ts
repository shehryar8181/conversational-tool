export type { EntitlementCheck, EntitlementId, PlanDefinition, PlanId } from './plan-types.js';

export {
  DEFAULT_ENTITLEMENT_POLICY,
  ENTITLEMENT_CAPABILITIES,
  ENTITLEMENT_QUOTA_METRICS,
  ENTITLEMENT_QUOTA_WINDOWS,
  PRO_ENTITLEMENT_POLICY,
  TEST_RESTRICTED_ENTITLEMENT_POLICY,
  capabilityIsAllowed,
  entitlementPolicySchema,
  entitlementQuotaLimitSchema,
  getBuiltinEntitlementPolicy,
  isEntitlementCapability,
  listBuiltinEntitlementPolicies,
  utcWindowBounds,
  type EntitlementCapability,
  type EntitlementPolicy,
  type EntitlementQuotaLimit,
  type EntitlementQuotaMetric,
  type EntitlementQuotaWindow,
} from './entitlement-policy.js';

export {
  PADDLE_ENTITLEMENT_SOURCE,
  PADDLE_SUBSCRIPTION_STATUSES,
  PRO_ENTITLEMENT_POLICY_KEY,
  PROTECTED_ENTITLEMENT_SOURCES,
  SUBSCRIPTION_PLAN_PRO,
  isPaddleSubscriptionStatus,
  isProtectedEntitlementSource,
  subscriptionStatusGrantsPaidAccess,
  type PaddleSubscriptionStatus,
} from './subscription-access-policy.js';

export {
  CHECKOUT_PLAN_IDS,
  isCheckoutPlanId,
  listCheckoutPlanOptions,
  type CheckoutPlanId,
  type CheckoutPlanOption,
} from './checkout-catalog.js';

export {
  createPaddleSdkTransactionProvider,
  createUnavailablePaddleTransactionProvider,
  type CreateCheckoutTransactionInput,
  type CreateCheckoutTransactionResult,
  type CreatePaddleSdkProviderOptions,
  type PaddleTransactionOutcome,
  type PaddleTransactionProvider,
} from './paddle-transaction-provider.js';

export {
  SUPPORTED_PADDLE_EVENT_TYPES,
  isSupportedPaddleEventType,
  verifyPaddleWebhookEvent,
  type SupportedPaddleEventType,
  type VerifiedPaddleWebhookEvent,
} from './paddle-webhook.js';

export {
  assessCommercialEntitlementReadiness,
  type CommercialEntitlementReadiness,
  type CommercialMatrixAssessmentStatus,
  type CommercialPlanMatrixDocument,
  type CommercialPlanMatrixEntry,
} from './commercial-plan-matrix.js';

export {
  assessCommercialMatrixFromDisk,
  loadCommercialPlanMatrixDocument,
  resolveCommercialMatrixPath,
} from './load-commercial-matrix.js';

export {
  detectPaddleApiKeyEnvironment,
  detectPaddleClientTokenEnvironment,
  findPaddleCredentialEnvironmentMismatches,
  normalizePaddleEnvironment,
  redactSecretPresence,
  type PaddleCredentialMismatch,
  type PaddleProviderEnvironment,
} from './paddle-environment.js';

export {
  probePaddleApiAuthentication,
  probePaddleNotificationSettings,
  probePaddlePrice,
  type PaddleApiAuthResult,
  type PaddleNotificationSettingsResult,
  type PaddlePriceReadinessResult,
  type PaddleReadinessErrorClass,
} from './paddle-readiness.js';
