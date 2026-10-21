import './load-root-env.js';

import { afterEach, describe, expect, it } from 'vitest';

import { USAGE_PERSIST_JOB } from './jobs/usage-persist.js';
import {
  createTestQueueEnvironment,
  type TestQueueEnvironment,
} from './testing/create-test-queue-environment.js';

describe('queue durable job idempotency (Phase 5 adversarial)', () => {
  let env: TestQueueEnvironment | undefined;

  afterEach(async () => {
    if (env) {
      await env.close();
      env = undefined;
    }
  });

  it('deduplicates usage.persist enqueue by stable attemptId jobId while work is pending', async () => {
    let resolveInsert!: (value: { created: boolean }) => void;
    const insertGate = new Promise<{ created: boolean }>((resolve) => {
      resolveInsert = resolve;
    });
    let insertCalls = 0;

    env = await createTestQueueEnvironment({
      additionalProcessors: {
        [USAGE_PERSIST_JOB]: async () => {
          insertCalls += 1;
          const result = await insertGate;
          return { created: result.created, attemptId: '11111111-1111-4111-8111-111111111111' };
        },
      },
    });

    const payload = {
      attemptId: '11111111-1111-4111-8111-111111111111',
      correlationId: 'corr-phase5',
      userId: '22222222-2222-4222-8222-222222222222',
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
    };

    const first = await env.manager.enqueueUsagePersist(payload);
    const second = await env.manager.enqueueUsagePersist(payload);
    expect(second.jobId).toBe(first.jobId);

    // Allow the single worker attempt to finish.
    resolveInsert({ created: true });
    const result = await env.manager.waitForJobResult<{ created: boolean }>(first.jobId, 20_000);
    expect(result.created).toBe(true);
    expect(insertCalls).toBe(1);
  }, 60_000);

  it('shuts down cleanly while a long-running job is in flight without crashing the runtime', async () => {
    let started = false;
    let resolveJob!: () => void;
    const hold = new Promise<void>((resolve) => {
      resolveJob = resolve;
    });

    env = await createTestQueueEnvironment({
      additionalProcessors: {
        [USAGE_PERSIST_JOB]: async () => {
          started = true;
          await hold;
          return {
            created: true,
            attemptId: '33333333-3333-4333-8333-333333333333',
          };
        },
      },
    });

    const payload = {
      attemptId: '33333333-3333-4333-8333-333333333333',
      correlationId: 'corr-shutdown',
      userId: '22222222-2222-4222-8222-222222222222',
      feature: 'answer_generation',
      operation: 'text_generation',
      provider: 'openai',
      model: 'fake',
      outcome: 'succeeded',
      measurementSource: 'provider_reported',
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };

    await env.manager.enqueueUsagePersist(payload);
    await viWaitFor(() => started);

    await env.worker.shutdown();
    expect(env.worker.getState()).not.toBe('READY');
    resolveJob();
  }, 60_000);
});

async function viWaitFor(predicate: () => boolean, timeoutMs = 10_000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('Timeout waiting for condition');
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
