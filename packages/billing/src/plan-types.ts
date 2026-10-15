/**
 * Plan / entitlement concept types.
 * Payment processing uses Paddle Billing (M59 sandbox checkout).
 * Subscription lifecycle and entitlement enforcement remain M60.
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
