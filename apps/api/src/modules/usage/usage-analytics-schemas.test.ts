import { describe, expect, it } from 'vitest';

import {
  adminUsageAnalyticsQuerySchema,
  resolveAnalyticsRange,
} from './usage-analytics-schemas.js';

describe('usage analytics schemas (M43)', () => {
  it('defaults preset to 7d', () => {
    const parsed = adminUsageAnalyticsQuerySchema.parse({});
    expect(parsed.preset).toBe('7d');
  });

  it('rejects custom preset without from/to', () => {
    const result = adminUsageAnalyticsQuerySchema.safeParse({ preset: 'custom' });
    expect(result.success).toBe(false);
  });

  it('accepts controlled feature and outcome filters', () => {
    const parsed = adminUsageAnalyticsQuerySchema.parse({
      preset: '24h',
      feature: 'answer_generation',
      outcome: 'failed',
      groupBy: 'provider',
      limit: '25',
    });
    expect(parsed.feature).toBe('answer_generation');
    expect(parsed.outcome).toBe('failed');
    expect(parsed.groupBy).toBe('provider');
    expect(parsed.limit).toBe(25);
  });

  it('rejects unknown feature identifiers', () => {
    const result = adminUsageAnalyticsQuerySchema.safeParse({
      feature: 'invented_feature',
    });
    expect(result.success).toBe(false);
  });

  it('rejects arbitrary groupBy dimensions', () => {
    const result = adminUsageAnalyticsQuerySchema.safeParse({
      groupBy: 'sql_injection',
    });
    expect(result.success).toBe(false);
  });

  it('resolves 24h preset with hourly buckets and half-open end at now', () => {
    const now = new Date('2026-10-12T12:00:00.000Z');
    const range = resolveAnalyticsRange(
      adminUsageAnalyticsQuerySchema.parse({ preset: '24h' }),
      now,
    );
    expect(range.to.toISOString()).toBe(now.toISOString());
    expect(range.from.toISOString()).toBe('2026-10-11T12:00:00.000Z');
    expect(range.bucket).toBe('hour');
  });

  it('rejects inverted custom ranges', () => {
    expect(() =>
      resolveAnalyticsRange(
        adminUsageAnalyticsQuerySchema.parse({
          preset: 'custom',
          from: '2026-10-12T00:00:00.000Z',
          to: '2026-10-11T00:00:00.000Z',
        }),
      ),
    ).toThrow(/before end/i);
  });

  it('rejects custom ranges longer than 90 days', () => {
    expect(() =>
      resolveAnalyticsRange(
        adminUsageAnalyticsQuerySchema.parse({
          preset: 'custom',
          from: '2026-01-01T00:00:00.000Z',
          to: '2026-05-01T00:00:00.000Z',
        }),
      ),
    ).toThrow(/90 days/i);
  });
});
