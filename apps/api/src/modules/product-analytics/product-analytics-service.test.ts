import { describe, expect, it, vi } from 'vitest';

import { PRODUCT_ANALYTICS_SCHEMA_VERSION } from '@project/validation';

import { ProductAnalyticsService } from './product-analytics-service.js';

describe('ProductAnalyticsService ingest boundaries', () => {
  it('discards events when consent is disabled without inserting', async () => {
    const insertIdempotentBatch = vi.fn();
    const service = new ProductAnalyticsService({} as never);
    (service as unknown as { repo: Record<string, unknown> }).repo = {
      insertIdempotentBatch,
    };
    (service as unknown as { requireActiveConsentState: (id: string) => Promise<boolean> }).requireActiveConsentState =
      async () => false;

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
