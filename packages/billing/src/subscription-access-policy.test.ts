import { describe, expect, it } from 'vitest';

import {
  isProtectedEntitlementSource,
  subscriptionStatusGrantsPaidAccess,
} from './subscription-access-policy.js';

describe('subscription access policy', () => {
  it('grants paid access for active, trialing, and past_due', () => {
    expect(subscriptionStatusGrantsPaidAccess('active')).toBe(true);
    expect(subscriptionStatusGrantsPaidAccess('trialing')).toBe(true);
    expect(subscriptionStatusGrantsPaidAccess('past_due')).toBe(true);
  });

  it('denies paid access for paused and canceled', () => {
    expect(subscriptionStatusGrantsPaidAccess('paused')).toBe(false);
    expect(subscriptionStatusGrantsPaidAccess('canceled')).toBe(false);
  });

  it('never grants paid access for unknown statuses', () => {
    expect(subscriptionStatusGrantsPaidAccess('unknown')).toBe(false);
    expect(subscriptionStatusGrantsPaidAccess('')).toBe(false);
  });

  it('protects admin and manual entitlement sources', () => {
    expect(isProtectedEntitlementSource('admin')).toBe(true);
    expect(isProtectedEntitlementSource('manual')).toBe(true);
    expect(isProtectedEntitlementSource('paddle')).toBe(false);
    expect(isProtectedEntitlementSource('system')).toBe(false);
  });
});
