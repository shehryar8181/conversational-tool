/**
 * Server-controlled checkout catalog (M59).
 * Maps internal plan identifiers to operator-configured Paddle Price IDs.
 * Does not invent prices, intervals, or commercial terms.
 */

export const CHECKOUT_PLAN_IDS = ['pro'] as const;

export type CheckoutPlanId = (typeof CHECKOUT_PLAN_IDS)[number];

export interface CheckoutPlanOption {
  readonly planId: CheckoutPlanId;
  /** Safe display label — not a price claim. */
  readonly label: string;
  readonly description: string;
  readonly available: boolean;
}

const PLAN_META: Record<
  CheckoutPlanId,
  { readonly label: string; readonly description: string }
> = {
  pro: {
    label: 'Pro',
    description: 'Checkout opens the operator-configured Pro price in the active Paddle environment.',
  },
};

export function isCheckoutPlanId(value: string): value is CheckoutPlanId {
  return (CHECKOUT_PLAN_IDS as readonly string[]).includes(value);
}

export function listCheckoutPlanOptions(
  priceIds: Readonly<Partial<Record<CheckoutPlanId, string>>>,
  checkoutEnabled: boolean,
): readonly CheckoutPlanOption[] {
  return CHECKOUT_PLAN_IDS.map((planId) => ({
    planId,
    label: PLAN_META[planId].label,
    description: PLAN_META[planId].description,
    available: checkoutEnabled && Boolean(priceIds[planId]),
  }));
}
