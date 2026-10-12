import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import { createId, ensureMigratedTestDatabase, truncateAllTables, type DatabaseHandle } from '@project/db';

import {
  buildTestApp,
  stubQueue,
  stubRedis,
  type TestAppBundle,
} from '../helpers/build-test-app.js';

const PASSWORD = 'FAKE_PASSWORD_ok12';

function cookieHeader(setCookie: string | string[] | undefined): string {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return values.map((entry) => entry.split(';')[0]).join('; ');
}

describe('Conversation history (M31)', () => {
  let database: DatabaseHandle;
  let bundle: TestAppBundle | undefined;
  let emailSender: FakeEmailSender;
  let unique = 0;

  beforeAll(async () => {
    const migrated = await ensureMigratedTestDatabase();
    database = migrated.handle;
  }, 120_000);

  beforeEach(async () => {
    if (bundle) {
      await bundle.close();
      bundle = undefined;
    }
    await truncateAllTables(database);
    emailSender = new FakeEmailSender();
    unique += 1;
    bundle = await buildTestApp({
      database,
      redisService: stubRedis(),
      queueService: stubQueue(),
      connectInfrastructure: false,
      emailSender,
      authConfig: {
        emailDeliveryEnabled: true,
        requireEmailVerification: false,
        rateLimitEnabled: false,
      },
    });
  }, 60_000);

  afterAll(async () => {
    if (bundle) {
      await bundle.close();
    }
    await database.close();
  });

  function app(): TestAppBundle {
    if (!bundle) {
      throw new Error('Test app was not initialized.');
    }
    return bundle;
  }

  async function authCookie(email: string): Promise<string> {
    const signup = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name: 'History User' },
    });
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  it('rejects unauthenticated history access', async () => {
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/conversation-history',
    });
    expect(response.statusCode).toBe(401);
  });

  it('records, lists, details, searches, and deletes owned history', async () => {
    const cookie = await authCookie(`history.${unique}@example.com`);
    const sessionId = createId();
    const requestId = createId();

    const turn = await app().app.inject({
      method: 'POST',
      url: `/api/v1/me/conversation-history/${sessionId}/turns`,
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        requestId,
        questionText: 'How do you debug a memory leak?',
        answerText: 'Capture a heap snapshot and compare retainers.',
        conversationMode: 'debugging',
        requestKind: 'assistance',
        automatic: false,
      },
    });
    expect(turn.statusCode).toBe(200);
    expect(turn.json().data.created).toBe(true);

    const duplicate = await app().app.inject({
      method: 'POST',
      url: `/api/v1/me/conversation-history/${sessionId}/turns`,
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        requestId,
        questionText: 'How do you debug a memory leak?',
        answerText: 'Capture a heap snapshot and compare retainers.',
        conversationMode: 'debugging',
      },
    });
    expect(duplicate.statusCode).toBe(200);
    expect(duplicate.json().data.created).toBe(false);

    const list = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/conversation-history?q=memory&page=1&pageSize=20',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().data.total).toBe(1);
    expect(list.json().data.sessions[0].id).toBe(sessionId);

    const detail = await app().app.inject({
      method: 'GET',
      url: `/api/v1/me/conversation-history/${sessionId}`,
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data.session.turns).toHaveLength(1);
    expect(detail.json().data.session.turns[0].questionText).toContain('memory leak');

    const deleted = await app().app.inject({
      method: 'DELETE',
      url: `/api/v1/me/conversation-history/${sessionId}`,
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json().data.deleted).toBe(true);

    const afterDelete = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/conversation-history',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(afterDelete.statusCode).toBe(200);
    expect(afterDelete.json().data.total).toBe(0);
  });

  it('does not expose another user session by id', async () => {
    const ownerCookie = await authCookie(`owner.${unique}@example.com`);
    const otherCookie = await authCookie(`intruder.${unique}@example.com`);
    const sessionId = createId();

    const turn = await app().app.inject({
      method: 'POST',
      url: `/api/v1/me/conversation-history/${sessionId}/turns`,
      headers: {
        cookie: ownerCookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        requestId: createId(),
        questionText: 'Private question',
        answerText: 'Private answer',
      },
    });
    expect(turn.statusCode).toBe(200);

    const snooping = await app().app.inject({
      method: 'GET',
      url: `/api/v1/me/conversation-history/${sessionId}`,
      headers: { cookie: otherCookie, origin: 'http://localhost:3000' },
    });
    expect(snooping.statusCode).toBe(404);
  });
});
