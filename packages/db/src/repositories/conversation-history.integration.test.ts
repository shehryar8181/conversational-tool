import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import '../load-root-env.js';

import type { DatabaseHandle } from '../client/connection.js';
import { createId } from '../lib/identifiers.js';
import { ensureMigratedTestDatabase, truncateAllTables } from '../testing/test-database.js';
import { ConversationHistoryRepository } from './conversation-history-repository.js';
import { UsersRepository } from './users-repository.js';

describe('conversation history repository', () => {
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

  it('records finalized turns idempotently and derives a title', async () => {
    const users = new UsersRepository(handle.db);
    const history = new ConversationHistoryRepository(handle.db);
    const user = await users.create({ email: `history-${createId()}@example.com` });
    const sessionId = createId();
    const requestId = createId();

    const first = await history.recordTurn({
      sessionId,
      userId: user.id,
      requestId,
      questionText: 'How would you design a rate limiter?',
      answerText: 'Use a token bucket per key with Redis.',
      conversationMode: 'system_design',
      automatic: true,
    });
    const duplicate = await history.recordTurn({
      sessionId,
      userId: user.id,
      requestId,
      questionText: 'How would you design a rate limiter?',
      answerText: 'Use a token bucket per key with Redis.',
      conversationMode: 'system_design',
      automatic: true,
    });

    expect(first.created).toBe(true);
    expect(duplicate.created).toBe(false);
    expect(duplicate.turn.id).toBe(first.turn.id);
    expect(first.session.title).toContain('rate limiter');
    expect(first.session.turnCount).toBe(1);

    const listed = await history.listSessions({
      userId: user.id,
      limit: 20,
      offset: 0,
    });
    expect(listed.total).toBe(1);
    expect(listed.sessions[0]?.id).toBe(sessionId);
  });

  it('scopes list/search/delete to the owning user', async () => {
    const users = new UsersRepository(handle.db);
    const history = new ConversationHistoryRepository(handle.db);
    const owner = await users.create({ email: `owner-${createId()}@example.com` });
    const other = await users.create({ email: `other-${createId()}@example.com` });
    const sessionId = createId();

    await history.recordTurn({
      sessionId,
      userId: owner.id,
      requestId: createId(),
      questionText: 'Explain React keys',
      answerText: 'Keys help reconcile list items.',
      conversationMode: 'technical_interview',
    });

    const otherList = await history.listSessions({
      userId: other.id,
      limit: 20,
      offset: 0,
      query: 'React',
    });
    expect(otherList.total).toBe(0);

    const ownerList = await history.listSessions({
      userId: owner.id,
      limit: 20,
      offset: 0,
      query: 'React',
    });
    expect(ownerList.total).toBe(1);

    const deletedByOther = await history.softDeleteSession(other.id, sessionId);
    expect(deletedByOther).toBe(false);
    expect(await history.findSessionForOwner(owner.id, sessionId)).not.toBeNull();

    const deleted = await history.softDeleteSession(owner.id, sessionId);
    expect(deleted).toBe(true);
    expect(await history.findSessionForOwner(owner.id, sessionId)).toBeNull();
  });

  it('ends a session without removing turns', async () => {
    const users = new UsersRepository(handle.db);
    const history = new ConversationHistoryRepository(handle.db);
    const user = await users.create({ email: `end-${createId()}@example.com` });
    const sessionId = createId();

    await history.recordTurn({
      sessionId,
      userId: user.id,
      requestId: createId(),
      questionText: 'What is a mutex?',
      answerText: 'A lock that serializes access to a critical section.',
    });

    const ended = await history.endSession(user.id, sessionId);
    expect(ended?.status).toBe('ended');
    const turns = await history.listTurnsForSession(user.id, sessionId);
    expect(turns).toHaveLength(1);
  });
});
