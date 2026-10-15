/**
 * M60 — verified Paddle subscription status → paid entitlement decision.
 * Does not invent grace periods; past_due preserves access during provider recovery.
 */

export const PADDLE_SUBSCRIPTION_STATUSES = [
  'trialing',
  'active',
  'past_due',
  'paused',
  'canceled',
] as const;

export type PaddleSubscriptionStatus = (typeof PADDLE_SUBSCRIPTION_STATUSES)[number];

/** Internal plan granted by a mapped paid subscription. */
export const SUBSCRIPTION_PLAN_PRO = 'pro' as const;

/** Entitlement policy key for the paid Pro plan (M38 catalog). */
export const PRO_ENTITLEMENT_POLICY_KEY = 'pro' as const;

/** Assignment source written by Paddle lifecycle sync. */
export const PADDLE_ENTITLEMENT_SOURCE = 'paddle' as const;

/** Sources that Paddle sync must not overwrite. */
export const PROTECTED_ENTITLEMENT_SOURCES = ['admin', 'manual'] as const;

export function isPaddleSubscriptionStatus(value: string): value is PaddleSubscriptionStatus {
  return (PADDLE_SUBSCRIPTION_STATUSES as readonly string[]).includes(value);
}

/**
 * Whether the verified provider status currently grants the mapped Pro plan.
 * Scheduled cancellation does not revoke while status remains active/trialing/past_due.
 */
export function subscriptionStatusGrantsPaidAccess(status: string): boolean {
  return status === 'active' || status === 'trialing' || status === 'past_due';
}

export function isProtectedEntitlementSource(source: string): boolean {
  return (PROTECTED_ENTITLEMENT_SOURCES as readonly string[]).includes(source);
}
