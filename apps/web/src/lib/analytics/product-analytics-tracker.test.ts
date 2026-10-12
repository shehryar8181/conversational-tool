import { describe, expect, it, vi } from 'vitest';

import { PRODUCT_ANALYTICS_SCHEMA_VERSION } from '@project/validation';

import { createProductAnalyticsTracker } from './product-analytics-tracker';

describe('product analytics tracker', () => {
  it('fails closed when consent is unknown or disabled', async () => {
    const ingest = vi.fn();
    const tracker = createProductAnalyticsTracker({
      fetchConsent: async () => false,
      ingest,
    });

    await tracker.track({
      name: 'feature_used',
      properties: { feature: 'meeting_assistance' },
    });
    expect(ingest).not.toHaveBeenCalled();
  });

  it('emits allowlisted events when consent is enabled', async () => {
    const ingest = vi.fn<
      (events: Array<{ name: string; schemaVersion: string }>) => Promise<void>
    >(async () => undefined);
    const tracker = createProductAnalyticsTracker({
      fetchConsent: async () => true,
      ingest,
    });

    await tracker.track({
      name: 'feature_used',
      properties: { feature: 'meeting_assistance' },
    });

    expect(ingest).toHaveBeenCalledTimes(1);
    expect(ingest.mock.calls[0]![0][0]?.name).toBe('feature_used');
    expect(ingest.mock.calls[0]![0][0]?.schemaVersion).toBe(PRODUCT_ANALYTICS_SCHEMA_VERSION);
  });

  it('stops after consent is invalidated to false', async () => {
    const ingest = vi.fn(async () => undefined);
    const tracker = createProductAnalyticsTracker({
      fetchConsent: async () => true,
      ingest,
    });
    await tracker.track({
      name: 'desktop_app_connected',
      properties: {},
    });
    tracker.invalidateConsent(false);
    await tracker.track({
      name: 'desktop_app_connected',
      properties: {},
    });
    expect(ingest).toHaveBeenCalledTimes(1);
  });
});
