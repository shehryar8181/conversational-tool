/**
 * Future billing concepts.
 * Stripe SDK and payment processing are intentionally not implemented.
 */

export type PlanId = 'free' | 'pro' | 'enterprise';

export type EntitlementId =
  'sessions.basic' | 'sessions.unlimited' | 'ai.transcription' | 'ai.vision' | 'admin.access';

export interface PlanDefinition {
  id: PlanId;
  entitlements: readonly EntitlementId[];
}

export interface EntitlementCheck {
  planId: PlanId;
  entitlement: EntitlementId;
  granted: boolean;
}
