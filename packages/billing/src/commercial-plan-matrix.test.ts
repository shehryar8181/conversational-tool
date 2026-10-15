import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ENTITLEMENT_POLICY,
  PRO_ENTITLEMENT_POLICY,
  entitlementPolicySchema,
} from './entitlement-policy.js';
import { assessCommercialEntitlementReadiness } from './commercial-plan-matrix.js';

describe('assessCommercialEntitlementReadiness', () => {
  it('blocks when no matrix is present and default/pro share capabilities', () => {
    const result = assessCommercialEntitlementReadiness();
    expect(result.status).toBe('missing');
    expect(result.productionBillingApproved).toBe(false);
    expect(result.defaultEqualsProCapabilities).toBe(true);
    expect(result.requiredOperatorAction).toMatch(/commercial-plan-matrix/i);
  });

  it('blocks when matrix is approved but entitlement policies are still identical', () => {
    const result = assessCommercialEntitlementReadiness({
      matrix: {
        schemaVersion: 1,
        approved: true,
        approvedAt: '2026-01-01T00:00:00.000Z',
        approvedBy: 'product-owner',
        environment: 'production',
        plans: [
          {
            planId: 'pro',
            paddlePriceId: 'pri_01example',
            currency: 'USD',
            billingInterval: 'month',
            entitlementPolicyKey: 'pro',
            customerFacingDescription: 'Pro',
            trialSupported: false,
          },
        ],
      },
      defaultPolicy: DEFAULT_ENTITLEMENT_POLICY,
      proPolicy: PRO_ENTITLEMENT_POLICY,
    });
    expect(result.status).toBe('capability_gap');
    expect(result.productionBillingApproved).toBe(false);
  });

  it('approves only when matrix is approved and policies differ', () => {
    const restrictedDefault = entitlementPolicySchema.parse({
      key: 'default',
      name: 'Free',
      allowAllCapabilities: false,
      allowedCapabilities: ['question_detection'],
      deniedCapabilities: [],
      quotas: [],
    });
    const result = assessCommercialEntitlementReadiness({
      matrix: {
        schemaVersion: 1,
        approved: true,
        approvedAt: '2026-01-01T00:00:00.000Z',
        approvedBy: 'product-owner',
        environment: 'production',
        plans: [
          {
            planId: 'pro',
            paddlePriceId: 'pri_01example',
            currency: 'USD',
            billingInterval: 'month',
            entitlementPolicyKey: 'pro',
            customerFacingDescription: 'Pro',
            trialSupported: false,
          },
        ],
      },
      defaultPolicy: restrictedDefault,
      proPolicy: PRO_ENTITLEMENT_POLICY,
    });
    expect(result.status).toBe('approved');
    expect(result.productionBillingApproved).toBe(true);
  });
});
