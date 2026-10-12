import { describe, expect, it } from 'vitest';

import { estimateUsageCost } from './estimate-usage-cost.js';

describe('estimateUsageCost', () => {
  it('returns unknown when usage is missing', () => {
    expect(estimateUsageCost({}, { inputToken: 0.001, outputToken: 0.002 })).toEqual({
      status: 'unknown',
      reason: 'missing_usage',
    });
  });

  it('returns unknown when rates are missing (never zero money)', () => {
    expect(estimateUsageCost({ inputTokens: 100, outputTokens: 20 })).toEqual({
      status: 'unknown',
      reason: 'missing_rates',
    });
  });

  it('estimates when complete rates and units are provided', () => {
    const result = estimateUsageCost(
      { inputTokens: 1_000, outputTokens: 200, cachedInputTokens: 400 },
      { inputToken: 0.01, outputToken: 0.02, cachedInputToken: 0.005 },
    );
    expect(result.status).toBe('estimated');
    // uncached 600 * 0.01 + cached 400 * 0.005 + output 200 * 0.02
    expect(result.amount).toBeCloseTo(6 + 2 + 4, 8);
  });

  it('does not treat partial modality usage as free', () => {
    expect(
      estimateUsageCost(
        { inputTokens: 10, imageCount: 1 },
        { inputToken: 0.01, outputToken: 0.02 },
      ),
    ).toEqual({ status: 'unknown', reason: 'partial_usage_without_rates' });
  });
});
