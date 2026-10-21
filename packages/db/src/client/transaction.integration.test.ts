import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import '../load-root-env.js';

import { eq, sql } from 'drizzle-orm';

import { DatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { AiUsageEventsRepository } from '../repositories/ai-usage-events-repository.js';
import { ConversationHistoryRepository } from '../repositories/conversation-history-repository.js';
import { UsersRepository } from '../repositories/users-repository.js';
import { aiUsageEvents } from '../schema/ai-usage-events.js';
import { conversationTurns } from '../schema/conversation-sessions.js';
import { ensureMigratedTestDatabase, truncateAllTables } from '../testing/test-database.js';
import type { DatabaseHandle } from './connection.js';
import { withTransaction } from './transaction.js';

describe('withTransaction (Phase 5 adversarial)', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    const setup = await ensureMigratedTestDatabase();
    handle = setup.handle;
  }, 120_000);

  afterAll(async () => {
    await handle?.close();
  });

  beforeEach(async () => {
    await truncateAllTables(handle);
  }, 60_000);

  it('rolls back earlier writes when the callback throws', async () => {
    const users = new UsersRepository(handle.db);
    const user = await users.create({ email: `tx-rollback-${createId()}@example.com` });
    const attemptId = createId();
    const now = new Date();

    await expect(
      withTransaction(handle.db, async (tx) => {
        await tx.insert(aiUsageEvents).values({
          id: createId(),
          attemptId,
          correlationId: 'corr-rollback',
          userId: user.id,
          feature: 'answer_generation',
          operation: 'text_generation',
          provider: 'openai',
          model: 'fake',
          outcome: 'succeeded',
          measurementSource: 'provider_reported',
          inputTokens: 1,
          outputTokens: 1,
          totalTokens: 2,
          startedAt: now,
          completedAt: now,
          createdAt: now,
        });
        throw new Error('forced mid-transaction failure');
      }),
    ).rejects.toMatchObject({ code: 'TRANSACTION_FAILURE' });

    const rows = await handle.db
      .select()
      .from(aiUsageEvents)
      .where(eq(aiUsageEvents.attemptId, attemptId));
    expect(rows).toHaveLength(0);
  });

  it('releases the pool after a failed transaction so a later request succeeds', async () => {
    await expect(
      withTransaction(handle.db, async () => {
        throw new DatabaseError('UNKNOWN', 'synthetic failure');
      }),
    ).rejects.toMatchObject({ code: 'UNKNOWN' });

    const result = await handle.pool.query('SELECT 1 AS ok');
    expect(result.rows[0]?.ok).toBe(1);

    await withTransaction(handle.db, async (tx) => {
      const ping = await tx.execute(sql`SELECT 1 AS ok`);
      expect(ping).toBeTruthy();
    });
  });

  it('keeps a single conversation turn under concurrent duplicate requestIds', async () => {
    const users = new UsersRepository(handle.db);
    const history = new ConversationHistoryRepository(handle.db);
    const user = await users.create({ email: `tx-race-${createId()}@example.com` });
    const sessionId = createId();
    const requestId = createId();

    const input = {
      sessionId,
      userId: user.id,
      requestId,
      questionText: 'What happens under concurrent duplicate turns?',
      answerText: 'Exactly one durable turn.',
      conversationMode: 'general' as const,
      automatic: true,
    };

    const results = await Promise.all([
      history.recordTurn(input),
      history.recordTurn(input),
      history.recordTurn(input),
    ]);

    const createdCount = results.filter((item) => item.created).length;
    expect(createdCount).toBe(1);
    expect(new Set(results.map((item) => item.turn.id)).size).toBe(1);

    const turns = await handle.db
      .select()
      .from(conversationTurns)
      .where(eq(conversationTurns.sessionId, sessionId));
    expect(turns).toHaveLength(1);
  });

  it('keeps a single usage row under concurrent identical attemptIds', async () => {
    const users = new UsersRepository(handle.db);
    const usage = new AiUsageEventsRepository(handle.db);
    const user = await users.create({ email: `usage-race-${createId()}@example.com` });
    const attemptId = createId();
    const now = new Date();

    const input = {
      attemptId,
      correlationId: `corr-${attemptId.slice(0, 8)}`,
      userId: user.id,
      feature: 'answer_generation',
      operation: 'text_generation',
      provider: 'openai',
      model: 'fake-model',
      outcome: 'succeeded',
      measurementSource: 'provider_reported',
      inputTokens: 3,
      outputTokens: 5,
      totalTokens: 8,
      startedAt: now,
      completedAt: now,
    };

    const results = await Promise.all([
      usage.insertIdempotent(input),
      usage.insertIdempotent(input),
      usage.insertIdempotent(input),
    ]);

    expect(results.filter((item) => item.created)).toHaveLength(1);
    expect(new Set(results.map((item) => item.row.id)).size).toBe(1);

    const listed = await usage.listForOwner(user.id, {
      from: new Date(Date.now() - 60_000),
      to: new Date(Date.now() + 60_000),
      limit: 10,
      offset: 0,
    });
    expect(listed).toHaveLength(1);
  });
});
