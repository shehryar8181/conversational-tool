import './load-root-env.js';

import { afterEach, describe, expect, it } from 'vitest';

import { USAGE_PERSIST_JOB } from './jobs/usage-persist.js';
import {
  createTestQueueEnvironment,
  type TestQueueEnvironment,
} from './testing/create-test-queue-environment.js';

/**
 * Bounded BullMQ pressure against namespaced local Redis (Phase 8).
 * Does not terminate the shared Redis container.
 */
describe('queue pressure and drain (Phase 8)', () => {
  let env: TestQueueEnvironment | undefined;

  afterEach(async () => {
    if (env) {
      await env.close();
      env = undefined;
    }
  });

  it('drains a bounded burst of distinct usage.persist jobs without unbounded retries', async () => {
    let completed = 0;
    const burst = 12;

    env = await createTestQueueEnvironment({
      additionalProcessors: {
        // JobProcessor signature is (payload, job) — not a BullMQ Job as the first argument.
        [USAGE_PERSIST_JOB]: async (payload) => {
          completed += 1;
          // Tiny artificial work to create queue depth without saturating the host.
          await new Promise((resolve) => setTimeout(resolve, 15));
          const attemptId =
            payload && typeof payload === 'object' && 'attemptId' in payload
              ? String((payload as { attemptId: string }).attemptId)
              : String(completed);
          return {
            created: true,
            attemptId,
          };
        },
      },
    });

    const enqueued: string[] = [];
    for (let i = 0; i < burst; i += 1) {
      const attemptId = `44444444-4444-4444-8444-${String(i).padStart(12, '0')}`;
      const result = await env.manager.enqueueUsagePersist({
        attemptId,
        correlationId: `corr-pressure-${i}`,
        userId: '55555555-5555-4555-8555-555555555555',
        feature: 'answer_generation',
        operation: 'text_generation',
        provider: 'openai',
        model: 'fake',
        outcome: 'succeeded',
        measurementSource: 'provider_reported',
        inputTokens: 1,
        outputTokens: 1,
        totalTokens: 2,
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
      });
      enqueued.push(result.jobId);
    }

    expect(new Set(enqueued).size).toBe(burst);

    const started = Date.now();
    await Promise.all(
      enqueued.map((jobId) => env!.manager.waitForJobResult<{ created: boolean }>(jobId, 30_000)),
    );
    const drainMs = Date.now() - started;

    expect(completed).toBe(burst);
    expect(drainMs).toBeLessThan(30_000);
  }, 90_000);

  it('exhausts configured retries for a persistently failing job without a retry storm', async () => {
    let attempts = 0;
    env = await createTestQueueEnvironment({
      additionalProcessors: {
        [USAGE_PERSIST_JOB]: async () => {
          attempts += 1;
          throw new Error('synthetic persistent failure');
        },
      },
    });

    const attemptId = '66666666-6666-4666-8666-666666666666';
    const { jobId } = await env.manager.enqueueUsagePersist({
      attemptId,
      correlationId: 'corr-fail',
      userId: '77777777-7777-4777-8777-777777777777',
      feature: 'answer_generation',
      operation: 'text_generation',
      provider: 'openai',
      model: 'fake',
      outcome: 'succeeded',
      measurementSource: 'provider_reported',
      inputTokens: 1,
      outputTokens: 1,
      totalTokens: 2,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    });

    await expect(env.manager.waitForJobResult(jobId, 30_000)).rejects.toBeTruthy();

    // defaultAttempts is typically 3 — allow a small buffer, forbid unbounded storms.
    expect(attempts).toBeGreaterThanOrEqual(1);
    expect(attempts).toBeLessThanOrEqual(5);
  }, 90_000);
});
