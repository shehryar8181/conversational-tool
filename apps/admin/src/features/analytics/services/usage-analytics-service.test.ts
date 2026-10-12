import { describe, expect, it, vi } from 'vitest';

import {
  fetchUsageAnalyticsOverview,
  formatCompleteness,
  formatTokenSum,
} from './usage-analytics-service';

describe('usage analytics service helpers (M43)', () => {
  it('formatTokenSum distinguishes unavailable from zero', () => {
    expect(formatTokenSum(null)).toBe('unavailable');
    expect(formatTokenSum(undefined)).toBe('unavailable');
    expect(formatTokenSum(0)).toBe('0');
    expect(formatTokenSum(1200)).toMatch(/1/);
  });

  it('formatCompleteness uses attempt count as denominator', () => {
    expect(formatCompleteness(0, 0)).toBe('n/a (no attempts)');
    expect(formatCompleteness(1, 2)).toContain('1/2');
    expect(formatCompleteness(1, 2)).toContain('50%');
  });

  it('fetchUsageAnalyticsOverview validates response and never invents zeros for null tokens', async () => {
    const get = vi.fn().mockResolvedValue({
      data: {
        from: '2026-10-01T00:00:00.000Z',
        to: '2026-10-08T00:00:00.000Z',
        interval: '[from, to)',
        bucketHint: 'day',
        filters: {
          feature: null,
          provider: null,
          model: null,
          outcome: null,
          userId: null,
        },
        definitions: {
          attempt: 'attempt',
          tokens: 'tokens',
          latency: 'latency',
          cost: 'cost omitted',
        },
        summary: {
          attemptCount: 1,
          succeededCount: 0,
          failedCount: 0,
          cancelledCount: 0,
          incompleteCount: 1,
          eventsWithProviderReportedUsage: 0,
          eventsWithoutUsageMetadata: 1,
          inputTokensSum: null,
          outputTokensSum: null,
          totalTokensSum: null,
          avgLatencyMs: null,
        },
      },
    });

    const data = await fetchUsageAnalyticsOverview(
      { preset: '7d' },
      undefined,
      { get } as never,
    );

    expect(get).toHaveBeenCalledWith(
      expect.stringContaining('/admin/usage/summary?'),
      expect.any(Object),
    );
    expect(data.summary.inputTokensSum).toBeNull();
    expect(data.summary.attemptCount).toBe(1);
    expect(data.definitions.cost).toContain('cost');
  });
});
