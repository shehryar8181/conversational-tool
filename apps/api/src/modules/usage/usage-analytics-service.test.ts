import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';

import type { Logger } from '@project/telemetry';

import { UsageMeteringService } from './usage-metering-service.js';

function loggerStub(): Logger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
}

describe('UsageMeteringService analytics (M43)', () => {
  it('getAnalyticsSummary uses half-open aggregateWithLatency and does not mutate events', async () => {
    const aggregateWithLatency = vi.fn().mockResolvedValue({
      eventCount: 2,
      succeededCount: 1,
      failedCount: 1,
      cancelledCount: 0,
      incompleteCount: 0,
      eventsWithUsageCount: 1,
      eventsWithoutUsageCount: 1,
      inputTokensSum: 10,
      outputTokensSum: null,
      totalTokensSum: null,
      avgLatencyMs: 120,
    });
    const service = new UsageMeteringService({ db: {} as never, logger: loggerStub() });
    const stub = service as unknown as {
      repo: { aggregateWithLatency: typeof aggregateWithLatency };
    };
    stub.repo.aggregateWithLatency = aggregateWithLatency;

    const from = new Date('2026-10-01T00:00:00.000Z');
    const to = new Date('2026-10-08T00:00:00.000Z');
    const summary = await service.getAnalyticsSummary({
      from,
      to,
      feature: 'answer_generation',
      userId: randomUUID(),
    });

    expect(aggregateWithLatency).toHaveBeenCalledWith(
      expect.objectContaining({
        from,
        to,
        feature: 'answer_generation',
      }),
    );
    expect(summary.eventCount).toBe(2);
    expect(summary.outputTokensSum).toBeNull();
    expect(summary.avgLatencyMs).toBe(120);
  });

  it('getAnalyticsBreakdown forwards controlled groupBy dimensions', async () => {
    const aggregateGrouped = vi.fn().mockResolvedValue([
      {
        key: 'openai',
        eventCount: 3,
        succeededCount: 2,
        failedCount: 1,
        cancelledCount: 0,
        incompleteCount: 0,
        eventsWithUsageCount: 3,
        eventsWithoutUsageCount: 0,
        inputTokensSum: 30,
        outputTokensSum: 12,
        totalTokensSum: 42,
      },
    ]);
    const service = new UsageMeteringService({ db: {} as never, logger: loggerStub() });
    const stub = service as unknown as {
      repo: { aggregateGrouped: typeof aggregateGrouped };
    };
    stub.repo.aggregateGrouped = aggregateGrouped;

    const rows = await service.getAnalyticsBreakdown({
      from: new Date('2026-10-01T00:00:00.000Z'),
      to: new Date('2026-10-02T00:00:00.000Z'),
      groupBy: 'provider',
      limit: 10,
    });

    expect(aggregateGrouped).toHaveBeenCalledWith(
      expect.objectContaining({
        from: expect.any(Date),
        to: expect.any(Date),
      }),
      'provider',
      10,
    );
    expect(rows[0]?.key).toBe('openai');
    expect(rows[0]?.inputTokensSum).toBe(30);
  });

  it('getAnalyticsTimeSeries uses requested UTC bucket', async () => {
    const aggregateTimeSeries = vi.fn().mockResolvedValue([
      {
        bucketStart: new Date('2026-10-01T00:00:00.000Z'),
        eventCount: 1,
        succeededCount: 1,
        failedCount: 0,
        cancelledCount: 0,
        incompleteCount: 0,
        eventsWithUsageCount: 0,
        eventsWithoutUsageCount: 1,
        inputTokensSum: null,
        outputTokensSum: null,
        totalTokensSum: null,
        avgLatencyMs: null,
      },
    ]);
    const service = new UsageMeteringService({ db: {} as never, logger: loggerStub() });
    const stub = service as unknown as {
      repo: { aggregateTimeSeries: typeof aggregateTimeSeries };
    };
    stub.repo.aggregateTimeSeries = aggregateTimeSeries;

    const points = await service.getAnalyticsTimeSeries({
      from: new Date('2026-10-01T00:00:00.000Z'),
      to: new Date('2026-10-02T00:00:00.000Z'),
      bucket: 'hour',
    });

    expect(aggregateTimeSeries).toHaveBeenCalledWith(expect.any(Object), 'hour');
    expect(points[0]?.inputTokensSum).toBeNull();
    expect(points[0]?.avgLatencyMs).toBeNull();
  });

  it('rejects inverted analytics ranges before querying', async () => {
    const service = new UsageMeteringService({ db: {} as never, logger: loggerStub() });
    await expect(
      service.getAnalyticsSummary({
        from: new Date('2026-10-10T00:00:00.000Z'),
        to: new Date('2026-10-01T00:00:00.000Z'),
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});
