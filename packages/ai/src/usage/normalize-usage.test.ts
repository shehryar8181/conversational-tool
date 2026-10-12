import { describe, expect, it } from 'vitest';

import {
  normalizeProviderTokenUsage,
  normalizeTranscriptionProviderUsage,
} from './normalize-usage.js';

describe('normalizeProviderTokenUsage', () => {
  it('marks missing usage as unavailable (not zero)', () => {
    expect(normalizeProviderTokenUsage(undefined)).toEqual({
      measurementSource: 'unavailable',
    });
    expect(normalizeProviderTokenUsage(undefined).inputTokens).toBeUndefined();
  });

  it('preserves valid zero-valued provider usage', () => {
    expect(
      normalizeProviderTokenUsage({
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      }),
    ).toEqual({
      measurementSource: 'provider_reported',
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      cachedInputTokens: undefined,
      reasoningTokens: undefined,
    });
  });

  it('drops negative and non-integer token fields', () => {
    const result = normalizeProviderTokenUsage({
      inputTokens: -1,
      outputTokens: 1.5,
      totalTokens: Number.POSITIVE_INFINITY,
    });
    expect(result).toEqual({ measurementSource: 'unavailable' });
  });

  it('derives total only from non-overlapping input+output', () => {
    expect(
      normalizeProviderTokenUsage({
        inputTokens: 10,
        outputTokens: 5,
      }),
    ).toMatchObject({
      measurementSource: 'provider_reported',
      totalTokens: 15,
    });
  });

  it('keeps provider total when present without summing cached', () => {
    expect(
      normalizeProviderTokenUsage({
        inputTokens: 10,
        outputTokens: 5,
        totalTokens: 12,
        cachedInputTokens: 3,
      }),
    ).toMatchObject({
      totalTokens: 12,
      cachedInputTokens: 3,
    });
  });
});

describe('normalizeTranscriptionProviderUsage', () => {
  it('maps token usage without inventing zeros', () => {
    expect(
      normalizeTranscriptionProviderUsage({
        type: 'tokens',
        inputTokens: 17,
        outputTokens: 9,
        totalTokens: 26,
      }),
    ).toEqual({
      measurementSource: 'provider_reported',
      inputTokens: 17,
      outputTokens: 9,
      totalTokens: 26,
    });
  });

  it('maps duration usage to audioDurationMs only', () => {
    expect(
      normalizeTranscriptionProviderUsage({
        type: 'duration',
        audioDurationMs: 1500,
      }),
    ).toEqual({
      measurementSource: 'provider_reported',
      audioDurationMs: 1500,
    });
  });

  it('does not treat missing transcription usage as zero', () => {
    expect(normalizeTranscriptionProviderUsage(undefined)).toEqual({
      measurementSource: 'unavailable',
    });
  });
});
