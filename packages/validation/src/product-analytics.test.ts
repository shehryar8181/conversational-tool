import { describe, expect, it } from 'vitest';

import {
  PRODUCT_ANALYTICS_SCHEMA_VERSION,
  productAnalyticsEventSchema,
  productAnalyticsIngestBodySchema,
} from './product-analytics.js';

const base = {
  eventId: '11111111-1111-4111-8111-111111111111',
  schemaVersion: PRODUCT_ANALYTICS_SCHEMA_VERSION,
  surface: 'web' as const,
};

describe('product analytics event contract', () => {
  it('accepts allowlisted events', () => {
    expect(
      productAnalyticsEventSchema.parse({
        ...base,
        name: 'feature_used',
        properties: { feature: 'meeting_assistance' },
      }),
    ).toMatchObject({ name: 'feature_used' });
  });

  it('rejects unknown event names and properties', () => {
    expect(() =>
      productAnalyticsEventSchema.parse({
        ...base,
        name: 'click_everywhere',
        properties: {},
      }),
    ).toThrow();

    expect(() =>
      productAnalyticsEventSchema.parse({
        ...base,
        name: 'feature_used',
        properties: { feature: 'meeting_assistance', email: 'x@y.com' },
      }),
    ).toThrow();
  });

  it('enforces batch size', () => {
    const event = {
      ...base,
      name: 'desktop_app_connected' as const,
      properties: {},
    };
    expect(() =>
      productAnalyticsIngestBodySchema.parse({
        events: Array.from({ length: 21 }, (_, i) => ({
          ...event,
          eventId: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`,
        })),
      }),
    ).toThrow();
  });

  it('rejects invalid feature enums and wrong schema versions', () => {
    expect(() =>
      productAnalyticsEventSchema.parse({
        ...base,
        name: 'feature_used',
        properties: { feature: 'not_a_real_feature' },
      }),
    ).toThrow();

    expect(() =>
      productAnalyticsEventSchema.parse({
        ...base,
        schemaVersion: '99',
        name: 'desktop_app_connected',
        properties: {},
      }),
    ).toThrow();
  });

  it('accepts session and preference events', () => {
    expect(
      productAnalyticsEventSchema.parse({
        ...base,
        name: 'product_session_completed',
        properties: { durationBucket: '1_to_5m' },
      }).name,
    ).toBe('product_session_completed');

    expect(
      productAnalyticsEventSchema.parse({
        ...base,
        name: 'preferences_category_updated',
        properties: { category: 'product_analytics', enabled: true },
      }).properties,
    ).toEqual({ category: 'product_analytics', enabled: true });
  });
});
