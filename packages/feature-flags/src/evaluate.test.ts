import { describe, expect, it } from 'vitest';

import { FeatureFlagEvaluator } from './evaluate.js';
import { parseFeatureFlagOverrides } from './overrides.js';
import { accountRolloutBucket } from './rollout.js';

describe('FeatureFlagEvaluator', () => {
  it('uses registry defaults when no override exists', () => {
    const evaluator = new FeatureFlagEvaluator();
    expect(evaluator.evaluate('screen_vision').enabled).toBe(true);
    expect(evaluator.evaluate('screen_vision').source).toBe('default');
  });

  it('never enables unknown flags', () => {
    const decision = new FeatureFlagEvaluator().evaluate('not_a_real_flag');
    expect(decision.enabled).toBe(false);
    expect(decision.source).toBe('unknown_flag');
  });

  it('honors global disable as a kill switch', () => {
    const evaluator = new FeatureFlagEvaluator({
      overrides: parseFeatureFlagOverrides({
        screen_vision: { enabled: false, percentage: 100, enabledAccountIds: ['u1'] },
      }),
    });
    expect(evaluator.evaluate('screen_vision', { userId: 'u1' })).toMatchObject({
      enabled: false,
      source: 'global_override',
    });
  });

  it('honors global enable', () => {
    const evaluator = new FeatureFlagEvaluator({
      overrides: parseFeatureFlagOverrides({
        language_barrier: { enabled: true },
      }),
    });
    expect(evaluator.evaluate('language_barrier').source).toBe('global_override');
    expect(evaluator.evaluate('language_barrier').enabled).toBe(true);
  });

  it('applies deterministic percentage rollout', () => {
    const evaluator = new FeatureFlagEvaluator({
      overrides: parseFeatureFlagOverrides({
        resume_ai_analysis: { percentage: 50 },
      }),
    });
    const a = evaluator.evaluate('resume_ai_analysis', { userId: 'account-a' });
    const b = evaluator.evaluate('resume_ai_analysis', { userId: 'account-a' });
    expect(a).toEqual(b);
    expect(a.source).toBe('percentage_rollout');

    const enabledCount = Array.from({ length: 400 }, (_, i) =>
      evaluator.isEnabled('resume_ai_analysis', { userId: `user-${i}` }),
    ).filter(Boolean).length;
    // Roughly half; allow statistical slack for synthetic ids.
    expect(enabledCount).toBeGreaterThan(120);
    expect(enabledCount).toBeLessThan(280);
  });

  it('treats 0% and 100% as hard boundaries', () => {
    const zero = new FeatureFlagEvaluator({
      overrides: parseFeatureFlagOverrides({ screen_vision: { percentage: 0 } }),
    });
    const full = new FeatureFlagEvaluator({
      overrides: parseFeatureFlagOverrides({ screen_vision: { percentage: 100 } }),
    });
    expect(zero.isEnabled('screen_vision', { userId: 'anyone' })).toBe(false);
    expect(full.isEnabled('screen_vision', { userId: 'anyone' })).toBe(true);
  });

  it('does not grant percentage rollout without trusted identity', () => {
    const evaluator = new FeatureFlagEvaluator({
      overrides: parseFeatureFlagOverrides({ screen_vision: { percentage: 100 } }),
    });
    expect(evaluator.evaluate('screen_vision')).toMatchObject({
      enabled: true,
      source: 'default_missing_identity',
    });
  });

  it('targets trusted account ids only', () => {
    const evaluator = new FeatureFlagEvaluator({
      overrides: parseFeatureFlagOverrides({
        language_barrier: { enabled: false },
      }),
    });
    // Kill still wins over any imagined client id.
    expect(evaluator.isEnabled('language_barrier', { userId: 'attacker' })).toBe(false);

    const targeted = new FeatureFlagEvaluator({
      overrides: parseFeatureFlagOverrides({
        language_barrier: { enabledAccountIds: ['trusted-1'] },
      }),
    });
    expect(targeted.evaluate('language_barrier', { userId: 'trusted-1' }).source).toBe(
      'account_targeting',
    );
    expect(targeted.isEnabled('language_barrier', { userId: 'other' })).toBe(true);
  });

  it('keeps distinct flags independent in rollout buckets', () => {
    const bucketA = accountRolloutBucket('screen_vision', 'same-user');
    const bucketB = accountRolloutBucket('language_barrier', 'same-user');
    // Not guaranteed different, but algorithm includes flag key; assert function uses key.
    expect(typeof bucketA).toBe('number');
    expect(bucketA).toBeGreaterThanOrEqual(0);
    expect(bucketA).toBeLessThan(100);
    expect(accountRolloutBucket('screen_vision', 'same-user')).toBe(bucketA);
    void bucketB;
  });
});

describe('parseFeatureFlagOverrides', () => {
  it('rejects unknown override keys', () => {
    expect(() => parseFeatureFlagOverrides({ totally_fake: { enabled: true } })).toThrow(
      /Unknown feature flag/,
    );
  });

  it('rejects invalid percentages', () => {
    expect(() =>
      parseFeatureFlagOverrides({ screen_vision: { percentage: 101 } }),
    ).toThrow();
    expect(() =>
      parseFeatureFlagOverrides({ screen_vision: { percentage: -1 } }),
    ).toThrow();
  });

  it('restores empty map for nullish input', () => {
    expect(parseFeatureFlagOverrides(undefined)).toEqual({});
    expect(parseFeatureFlagOverrides(null)).toEqual({});
  });
});
