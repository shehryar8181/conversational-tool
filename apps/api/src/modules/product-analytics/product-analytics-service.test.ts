import { describe, expect, it, vi } from 'vitest';

import { PRODUCT_ANALYTICS_SCHEMA_VERSION } from '@project/validation';

import { ProductAnalyticsService } from './product-analytics-service.js';

describe('ProductAnalyticsService ingest boundaries', () => {
  it('discards events when consent is disabled without inserting', async () => {
    const insertIdempotentBatch = vi.fn();
    const service = new ProductAnalyticsService({} as never);
    // Override private repo via prototype-level stub through casting.
    (service as unknown as { repo: Record<string, unknown> }).repo = {
      isConsentEnabled: vi.fn(async () => false),
      insertIdempotentBatch,
    };
    (service as unknown as { assertActiveUser: () => Promise<void> }).assertActiveUser = async () =>
      undefined;

    const result = await service.ingest('user-1', {
      events: [
        {
          eventId: '11111111-1111-4111-8111-111111111111',
          name: 'feature_used',
          schemaVersion: PRODUCT_ANALYTICS_SCHEMA_VERSION,
          surface: 'web',
          properties: { feature: 'meeting_assistance' },
        },
      ],
    });

    expect(result).toEqual({ accepted: 0, duplicates: 0, discarded: 1 });
    expect(insertIdempotentBatch).not.toHaveBeenCalled();
  });
});
