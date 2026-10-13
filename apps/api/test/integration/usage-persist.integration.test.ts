import '../helpers/load-test-env.js';

import { randomUUID } from 'node:crypto';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  AiUsageEventsRepository,
  createUserWithPersonalWorkspace,
  ensureMigratedTestDatabase,
  truncateAllTables,
  type DatabaseHandle,
} from '@project/db';
import {
  createTestQueueEnvironment,
  processUsagePersist,
  USAGE_PERSIST_JOB,
  type TestQueueEnvironment,
  type UsagePersistResult,
} from '@project/queue';

/**
 * Cross-service integration: BullMQ usage.persist → worker processor → Postgres ledger (M37/M56).
 * Uses isolated Redis queue prefix + dedicated *_test database. No AI provider calls.
 */
describe('Usage persist queue → database (M56)', () => {
  let database: DatabaseHandle;
  let env: TestQueueEnvironment | undefined;
  let userId: string;

  beforeAll(async () => {
    const migrated = await ensureMigratedTestDatabase();
    database = migrated.handle;
  }, 120_000);

  beforeEach(async () => {
    await truncateAllTables(database);
    const onboarded = await createUserWithPersonalWorkspace(database.db, {
      user: { email: `usage-persist-${randomUUID()}@example.com` },
    });
    userId = onboarded.user.id;

    const usageRepo = new AiUsageEventsRepository(database.db);
    env = await createTestQueueEnvironment({
      additionalProcessors: {
        [USAGE_PERSIST_JOB]: async (payload) =>
          processUsagePersist(payload, {
            insertIdempotent: (input) => usageRepo.insertIdempotent(input),
          }),
      },
    });
  }, 60_000);

  afterEach(async () => {
    if (env) {
      await env.close();
      env = undefined;
    }
  });

  afterAll(async () => {
    if (database) {
      await database.close().catch(() => undefined);
    }
  });

  function payload(overrides: Record<string, unknown> = {}) {
    const attemptId = randomUUID();
    const now = new Date();
    return {
      attemptId,
      correlationId: `corr-${attemptId.slice(0, 8)}`,
      userId,
      feature: 'vision_understanding',
      operation: 'vision',
      provider: 'openai',
      model: 'gpt-4.1-mini',
      outcome: 'succeeded',
      measurementSource: 'provider_reported',
      inputTokens: 12,
      outputTokens: 34,
      totalTokens: 46,
      startedAt: new Date(now.getTime() - 1_000).toISOString(),
      completedAt: now.toISOString(),
      ...overrides,
    };
  }

  it('persists a usage event from a real queue job into PostgreSQL', async () => {
    const body = payload();
    const enqueued = await env!.manager.enqueueUsagePersist(body);
    expect(enqueued.jobName).toBe(USAGE_PERSIST_JOB);
    expect(enqueued.jobId).toBe(`usage-${body.attemptId}`);
    expect(enqueued.jobId).not.toContain(':');

    const result = await env!.manager.waitForJobResult<UsagePersistResult>(
      enqueued.jobId,
      20_000,
    );
    expect(result.created).toBe(true);
    expect(result.attemptId).toBe(body.attemptId);

    const usageRepo = new AiUsageEventsRepository(database.db);
    const rows = await usageRepo.listForOwner(userId, {
      from: new Date(Date.now() - 60_000),
      to: new Date(Date.now() + 60_000),
      limit: 10,
      offset: 0,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.attemptId).toBe(body.attemptId);
    expect(rows[0]!.feature).toBe('vision_understanding');
    expect(rows[0]!.inputTokens).toBe(12);
    expect(rows[0]!.outputTokens).toBe(34);
    expect(rows[0]!.totalTokens).toBe(46);
    expect(rows[0]!.provider).toBe('openai');
    expect(rows[0]!.model).toBe('gpt-4.1-mini');
  }, 60_000);

  it('is idempotent for duplicate attemptId deliveries', async () => {
    const body = payload({ inputTokens: 7, outputTokens: 9, totalTokens: 16 });
    const first = await env!.manager.enqueueUsagePersist(body);
    const firstResult = await env!.manager.waitForJobResult<UsagePersistResult>(
      first.jobId,
      20_000,
    );
    expect(firstResult.created).toBe(true);

    // Same attemptId → same BullMQ jobId; remove completed job then re-enqueue.
    await env!.manager.removeJob(first.jobId);
    const second = await env!.manager.enqueueUsagePersist(body);
    const secondResult = await env!.manager.waitForJobResult<UsagePersistResult>(
      second.jobId,
      20_000,
    );
    expect(secondResult.created).toBe(false);
    expect(secondResult.attemptId).toBe(body.attemptId);

    const usageRepo = new AiUsageEventsRepository(database.db);
    const rows = await usageRepo.listForOwner(userId, {
      from: new Date(Date.now() - 60_000),
      to: new Date(Date.now() + 60_000),
      limit: 10,
      offset: 0,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.inputTokens).toBe(7);
  }, 60_000);

  it('rejects malformed usage.persist payloads without writing rows', async () => {
    const usageRepo = new AiUsageEventsRepository(database.db);
    await expect(
      processUsagePersist(
        { attemptId: 'not-a-uuid', userId },
        { insertIdempotent: (input) => usageRepo.insertIdempotent(input) },
      ),
    ).rejects.toMatchObject({ code: 'INVALID_PAYLOAD' });
  });
});
