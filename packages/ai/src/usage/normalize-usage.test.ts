import { describe, expect, it } from 'vitest';

import { normalizeProviderTokenUsage } from './normalize-usage.js';

describe('normalizeProviderTokenUsage', () => {
  it('marks missing usage as unavailable (not zero)', () => {
    expect(normalizeProviderTokenUsage(undefined)).toEqual({
      measurementSource: 'unavailable',
    });
    expect(normalizeProviderTokenUsage(null)).toEqual({
      measurementSource: 'unavailable',
    });
  });

  it('accepts provider-reported zero tokens', () => {
    expect(
      normalizeProviderTokenUsage({
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      }),
    ).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      cachedInputTokens: undefined,
      reasoningTokens: undefined,
      measurementSource: 'provider_reported',
    });
  });

  it('rejects negative and non-integer values', () => {
    expect(
      normalizeProviderTokenUsage({
        inputTokens: -1,
        outputTokens: 1.5,
        totalTokens: Number.NaN,
      }),
    ).toEqual({ measurementSource: 'unavailable' });
  });

  it('derives total only from valid input+output when total omitted', () => {
    expect(
      normalizeProviderTokenUsage({
        inputTokens: 10,
        outputTokens: 5,
      }),
    ).toMatchObject({
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
      measurementSource: 'provider_reported',
    });
  });

  it('preserves provider total without adding overlapping cached tokens', () => {
    expect(
      normalizeProviderTokenUsage({
        inputTokens: 100,
        outputTokens: 20,
        totalTokens: 120,
        cachedInputTokens: 40,
      }),
    ).toMatchObject({
      totalTokens: 120,
      cachedInputTokens: 40,
    });
  });
});
