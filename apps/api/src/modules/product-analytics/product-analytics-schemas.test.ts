import { describe, expect, it } from 'vitest';

import {
  adminProductAnalyticsQuerySchema,
  resolveProductAnalyticsRange,
} from './product-analytics-schemas.js';

describe('product analytics admin schemas', () => {
  it('resolves presets as half-open UTC windows', () => {
    const now = new Date('2026-10-13T12:00:00.000Z');
    const week = resolveProductAnalyticsRange({ preset: '7d' }, now);
    expect(week.to.toISOString()).toBe(now.toISOString());
    expect(week.from.toISOString()).toBe('2026-10-06T12:00:00.000Z');
  });

  it('rejects inverted and oversized custom ranges', () => {
    expect(() =>
      resolveProductAnalyticsRange({
        preset: 'custom',
        from: '2026-10-10T00:00:00.000Z',
        to: '2026-10-01T00:00:00.000Z',
      }),
    ).toThrow(/before end/);

    expect(() =>
      resolveProductAnalyticsRange({
        preset: 'custom',
        from: '2026-01-01T00:00:00.000Z',
        to: '2026-06-01T00:00:00.000Z',
      }),
    ).toThrow(/90 days/);
  });

  it('requires from/to for custom preset', () => {
    expect(() => adminProductAnalyticsQuerySchema.parse({ preset: 'custom' })).toThrow();
  });
});
