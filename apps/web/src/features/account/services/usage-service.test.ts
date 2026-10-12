import { describe, expect, it, vi } from 'vitest';

import { createUsagePortalService } from './usage-service';

describe('usagePortalService (M45)', () => {
  it('parses usage summary and keeps null token sums', async () => {
    const get = vi.fn().mockResolvedValue({
      data: {
        from: '2026-10-01T00:00:00.000Z',
        to: '2026-10-08T00:00:00.000Z',
        summary: {
          eventCount: 2,
          succeededCount: 1,
          failedCount: 1,
          cancelledCount: 0,
          incompleteCount: 0,
          eventsWithProviderReportedUsage: 1,
          eventsWithoutUsageMetadata: 1,
          inputTokensSum: null,
          outputTokensSum: null,
          totalTokensSum: null,
          note: 'Some events have unavailable token quantities',
        },
      },
    });

    const service = createUsagePortalService({ get } as never);
    const result = await service.getUsageSummary();
    expect(result.summary.inputTokensSum).toBeNull();
    expect(result.summary.eventCount).toBe(2);
    expect(get).toHaveBeenCalledWith('/me/usage/summary', expect.any(Object));
  });

  it('parses entitlements without inventing quota remaining', async () => {
    const get = vi.fn().mockResolvedValue({
      data: {
        policyKey: 'free',
        policyName: 'Free',
        capabilities: [{ capability: 'answer_generation', allowed: true }],
        quotas: [
          {
            metric: 'requests',
            window: 'day',
            limit: 100,
            scope: 'account',
            capability: null,
          },
        ],
      },
    });
    const service = createUsagePortalService({ get } as never);
    const result = await service.getEntitlements();
    expect(result.policyKey).toBe('free');
    expect(result.quotas[0]?.limit).toBe(100);
  });
});
