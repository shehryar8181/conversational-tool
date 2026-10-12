import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ENTITLEMENT_POLICY,
  TEST_RESTRICTED_ENTITLEMENT_POLICY,
  capabilityIsAllowed,
  entitlementPolicySchema,
  utcWindowBounds,
} from './entitlement-policy.js';

describe('entitlement policy catalog', () => {
  it('default policy allows all capabilities and has no quotas', () => {
    expect(DEFAULT_ENTITLEMENT_POLICY.quotas).toEqual([]);
    expect(capabilityIsAllowed(DEFAULT_ENTITLEMENT_POLICY, 'realtime_transcription')).toBe(true);
    expect(capabilityIsAllowed(DEFAULT_ENTITLEMENT_POLICY, 'resume_extraction')).toBe(true);
  });

  it('test restricted policy denies and limits as configured', () => {
    expect(capabilityIsAllowed(TEST_RESTRICTED_ENTITLEMENT_POLICY, 'resume_extraction')).toBe(
      false,
    );
    expect(capabilityIsAllowed(TEST_RESTRICTED_ENTITLEMENT_POLICY, 'answer_generation')).toBe(
      true,
    );
    expect(TEST_RESTRICTED_ENTITLEMENT_POLICY.quotas[0]?.limit).toBe(2);
  });

  it('rejects negative and malformed limits', () => {
    const result = entitlementPolicySchema.safeParse({
      key: 'bad',
      name: 'Bad',
      quotas: [{ metric: 'request_attempts', window: 'day', limit: -1, scope: 'account' }],
    });
    expect(result.success).toBe(false);
  });

  it('computes deterministic UTC day and month windows', () => {
    const now = new Date('2026-03-15T12:34:56.000Z');
    const day = utcWindowBounds('day', now);
    expect(day.start.toISOString()).toBe('2026-03-15T00:00:00.000Z');
    expect(day.end.toISOString()).toBe('2026-03-16T00:00:00.000Z');
    const month = utcWindowBounds('month', now);
    expect(month.start.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(month.end.toISOString()).toBe('2026-04-01T00:00:00.000Z');
  });
});
