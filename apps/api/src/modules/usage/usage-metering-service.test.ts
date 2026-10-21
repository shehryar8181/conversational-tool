import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';

import type { AiUsageEventDraft } from '@project/ai';
import type { Logger } from '@project/telemetry';

import { UsageMeteringService } from './usage-metering-service.js';

function draft(overrides?: Partial<AiUsageEventDraft>): AiUsageEventDraft {
  const now = new Date();
  return {
    attemptId: randomUUID(),
    correlationId: 'corr',
    userId: randomUUID(),
    feature: 'answer_generation',
    operation: 'text_generation',
    provider: 'openai',
    model: 'gpt-test',
    outcome: 'succeeded',
    usage: {
      measurementSource: 'provider_reported',
      inputTokens: 3,
      outputTokens: 2,
      totalTokens: 5,
    },
    startedAt: now,
    completedAt: now,
    ...overrides,
  };
}

describe('UsageMeteringService persistence recovery', () => {
  it('enqueues durable retry when DB insert fails and does not claim success', async () => {
    const logger: Logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    };
    const enqueuePersist = vi.fn().mockResolvedValue(undefined);
    const service = new UsageMeteringService({
      db: {
        insert: () => {
          throw new Error('db down');
        },
      } as never,
      logger,
      enqueuePersist,
    });

    // Force repository failure by stubbing via prototype if needed — use a failing insert path:
    // Replace repo method after construction.
    const failing = service as unknown as {
      repo: { insertIdempotent: () => Promise<unknown> };
    };
    failing.repo.insertIdempotent = vi.fn().mockRejectedValue(new Error('db down'));

    const event = draft();
    await service.record(event);

    expect(enqueuePersist).toHaveBeenCalledTimes(1);
    expect(enqueuePersist.mock.calls[0]?.[0]?.attemptId).toBe(event.attemptId);
    expect(enqueuePersist.mock.calls[0]?.[0]?.inputTokens).toBe(3);
    expect(logger.warn).toHaveBeenCalledWith(
      'ai-usage-metering-persist-failed',
      expect.objectContaining({ feature: 'answer_generation' }),
    );
    expect(logger.info).toHaveBeenCalledWith(
      'ai-usage-metering-persist-enqueued',
      expect.objectContaining({ feature: 'answer_generation' }),
    );
    expect(logger.error).not.toHaveBeenCalledWith(
      'ai-usage-metering-gap',
      expect.anything(),
    );
  });

  it('does not throw to the caller when both DB insert and enqueue fail (documented fail-open)', async () => {
    const logger: Logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    };
    const service = new UsageMeteringService({
      db: {} as never,
      logger,
      enqueuePersist: vi.fn().mockRejectedValue(new Error('redis down')),
    });
    const failing = service as unknown as {
      repo: { insertIdempotent: () => Promise<unknown> };
    };
    failing.repo.insertIdempotent = vi.fn().mockRejectedValue(new Error('db down'));

    await expect(service.record(draft())).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(
      'ai-usage-metering-gap',
      expect.objectContaining({ completeness: 'uncertain' }),
    );
  });

  it('logs an observable metering gap when enqueue also fails', async () => {
    const logger: Logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    };
    const service = new UsageMeteringService({
      db: {} as never,
      logger,
      enqueuePersist: vi.fn().mockRejectedValue(new Error('redis down')),
    });
    const failing = service as unknown as {
      repo: { insertIdempotent: () => Promise<unknown> };
    };
    failing.repo.insertIdempotent = vi.fn().mockRejectedValue(new Error('db down'));

    await service.record(draft());

    expect(logger.error).toHaveBeenCalledWith(
      'ai-usage-metering-gap',
      expect.objectContaining({ completeness: 'uncertain' }),
    );
  });

  it('idempotent persistFromPayload does not invent zero usage', async () => {
    const logger: Logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    };
    const insertIdempotent = vi.fn().mockResolvedValue({ created: true, row: {} });
    const service = new UsageMeteringService({ db: {} as never, logger });
    const stub = service as unknown as {
      repo: { insertIdempotent: typeof insertIdempotent };
    };
    stub.repo.insertIdempotent = insertIdempotent;

    const event = draft({
      usage: { measurementSource: 'unavailable' },
    });
    await service.persistFromPayload({
      attemptId: event.attemptId,
      correlationId: event.correlationId,
      userId: event.userId,
      feature: event.feature,
      operation: event.operation,
      provider: event.provider,
      model: event.model,
      outcome: event.outcome,
      measurementSource: 'unavailable',
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      cachedInputTokens: null,
      reasoningTokens: null,
      audioDurationMs: null,
      startedAt: event.startedAt.toISOString(),
      completedAt: event.completedAt.toISOString(),
    });

    expect(insertIdempotent).toHaveBeenCalledWith(
      expect.objectContaining({
        measurementSource: 'unavailable',
        inputTokens: null,
        totalTokens: null,
      }),
    );
  });
});
