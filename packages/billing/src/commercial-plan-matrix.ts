/**
 * M61 — commercial plan / entitlement matrix assessment.
 *
 * Does not invent prices, quotas, or free/paid capability splits.
 * An approved operator matrix is required before paid production value
 * can be claimed as commercially validated.
 */

import {
  DEFAULT_ENTITLEMENT_POLICY,
  PRO_ENTITLEMENT_POLICY,
  type EntitlementPolicy,
} from './entitlement-policy.js';
import { CHECKOUT_PLAN_IDS, type CheckoutPlanId } from './checkout-catalog.js';

export type CommercialMatrixAssessmentStatus =
  | 'approved'
  | 'missing'
  | 'invalid'
  | 'capability_gap';

export interface CommercialPlanMatrixEntry {
  readonly planId: CheckoutPlanId;
  readonly paddlePriceId: string;
  readonly currency: string;
  readonly billingInterval: string;
  readonly entitlementPolicyKey: string;
  readonly customerFacingDescription: string;
  readonly trialSupported: boolean;
}

export interface CommercialPlanMatrixDocument {
  readonly schemaVersion: 1;
  /** Operator attestation — must be true for commercial approval. */
  readonly approved: boolean;
  readonly approvedAt: string | null;
  readonly approvedBy: string | null;
  readonly environment: 'sandbox' | 'production';
  readonly plans: readonly CommercialPlanMatrixEntry[];
  readonly notes?: string;
}

export interface CommercialEntitlementReadiness {
  readonly status: CommercialMatrixAssessmentStatus;
  readonly productionBillingApproved: boolean;
  readonly defaultEqualsProCapabilities: boolean;
  readonly detail: string;
  readonly requiredOperatorAction: string | null;
}

function policiesShareUnrestrictedCapabilities(
  left: EntitlementPolicy,
  right: EntitlementPolicy,
): boolean {
  return (
    left.allowAllCapabilities === right.allowAllCapabilities &&
    left.allowAllCapabilities === true &&
    left.deniedCapabilities.length === 0 &&
    right.deniedCapabilities.length === 0 &&
    left.quotas.length === 0 &&
    right.quotas.length === 0
  );
}

/**
 * Assess whether an approved commercial free/paid entitlement distinction exists.
 * Builtin `default` and `pro` currently share unrestricted capabilities (M60).
 */
export function assessCommercialEntitlementReadiness(input?: {
  readonly matrix?: CommercialPlanMatrixDocument | null;
  readonly defaultPolicy?: EntitlementPolicy;
  readonly proPolicy?: EntitlementPolicy;
}): CommercialEntitlementReadiness {
  const defaultPolicy = input?.defaultPolicy ?? DEFAULT_ENTITLEMENT_POLICY;
  const proPolicy = input?.proPolicy ?? PRO_ENTITLEMENT_POLICY;
  const defaultEqualsPro = policiesShareUnrestrictedCapabilities(defaultPolicy, proPolicy);
  const matrix = input?.matrix ?? null;

  if (!matrix) {
    return {
      status: 'missing',
      productionBillingApproved: false,
      defaultEqualsProCapabilities: defaultEqualsPro,
      detail:
        'No approved commercial plan/price/entitlement matrix is present. Paid production value is not commercially validated.',
      requiredOperatorAction:
        'Provide an approved commercial-plan-matrix.json (see infrastructure/ops/billing/commercial-plan-matrix.example.json) that defines free vs paid capabilities, live Price IDs, currency, and interval — then implement the corresponding M38 policy distinction.',
    };
  }

  if (matrix.schemaVersion !== 1) {
    return {
      status: 'invalid',
      productionBillingApproved: false,
      defaultEqualsProCapabilities: defaultEqualsPro,
      detail: 'Commercial plan matrix schemaVersion is unsupported.',
      requiredOperatorAction: 'Use schemaVersion 1 from the example matrix template.',
    };
  }

  if (!matrix.approved) {
    return {
      status: 'missing',
      productionBillingApproved: false,
      defaultEqualsProCapabilities: defaultEqualsPro,
      detail: 'Commercial plan matrix document exists but is not marked approved.',
      requiredOperatorAction:
        'Obtain product-owner approval, set approved=true with approvedAt/approvedBy, and implement the entitlement distinction before live paid checkout.',
    };
  }

  if (!Array.isArray(matrix.plans) || matrix.plans.length === 0) {
    return {
      status: 'invalid',
      productionBillingApproved: false,
      defaultEqualsProCapabilities: defaultEqualsPro,
      detail: 'Approved matrix must list at least one plan entry.',
      requiredOperatorAction: 'Add plan rows with live Price IDs and entitlement policy keys.',
    };
  }

  for (const plan of matrix.plans) {
    if (!(CHECKOUT_PLAN_IDS as readonly string[]).includes(plan.planId)) {
      return {
        status: 'invalid',
        productionBillingApproved: false,
        defaultEqualsProCapabilities: defaultEqualsPro,
        detail: `Matrix references unknown planId "${plan.planId}".`,
        requiredOperatorAction: 'Use only server allowlisted plan IDs (currently: pro).',
      };
    }
    if (!plan.paddlePriceId?.trim() || !plan.currency?.trim() || !plan.billingInterval?.trim()) {
      return {
        status: 'invalid',
        productionBillingApproved: false,
        defaultEqualsProCapabilities: defaultEqualsPro,
        detail: `Matrix entry for ${plan.planId} is missing price, currency, or billing interval.`,
        requiredOperatorAction: 'Fill all required commercial fields from the approved Paddle catalog.',
      };
    }
  }

  if (defaultEqualsPro) {
    return {
      status: 'capability_gap',
      productionBillingApproved: false,
      defaultEqualsProCapabilities: true,
      detail:
        'Matrix is marked approved, but builtin default and pro entitlement policies still share unrestricted capabilities. Paid checkout would not deliver differentiated product value.',
      requiredOperatorAction:
        'Implement an approved free/paid capability or quota distinction in M38 entitlement policies before claiming commercial billing readiness.',
    };
  }

  return {
    status: 'approved',
    productionBillingApproved: true,
    defaultEqualsProCapabilities: false,
    detail: 'Approved commercial matrix is present and entitlement policies differ as required.',
    requiredOperatorAction: null,
  };
}
