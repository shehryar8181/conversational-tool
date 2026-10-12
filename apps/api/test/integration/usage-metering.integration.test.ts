import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import { ensureMigratedTestDatabase, truncateAllTables, type DatabaseHandle } from '@project/db';

import { UsageMeteringService } from '../../src/modules/usage/usage-metering-service.js';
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

describe('AI usage metering (M37)', () => {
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

  async function authCookie(email: string): Promise<{ cookie: string; userId: string }> {
    const signup = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name: 'Usage User' },
    });
    expect(signup.statusCode).toBe(200);
    const body = signup.json() as { user?: { id?: string } };
    const userId = body.user?.id;
    expect(userId).toBeTruthy();
    return {
      cookie: cookieHeader(signup.headers['set-cookie']),
      userId: userId as string,
    };
  }

  it('rejects unauthenticated usage summary', async () => {
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/usage/summary',
    });
    expect(response.statusCode).toBe(401);
  });

  it('persists usage idempotently and aggregates without inventing zeros', async () => {
    const { cookie, userId } = await authCookie(`usage.${unique}@example.com`);
    const service = new UsageMeteringService({
      db: app().app.appContext.database.db,
      logger: app().app.appContext.logger,
    });

    const attemptId = randomUUID();
    const startedAt = new Date();
    const completedAt = new Date();
    await service.record({
      attemptId,
      correlationId: 'corr-a',
      userId,
      feature: 'answer_generation',
      operation: 'text_generation',
      provider: 'openai',
      model: 'gpt-test',
      outcome: 'succeeded',
      usage: {
        measurementSource: 'provider_reported',
        inputTokens: 10,
        outputTokens: 5,
        totalTokens: 15,
      },
      startedAt,
      completedAt,
    });
    await service.record({
      attemptId,
      correlationId: 'corr-a',
      userId,
      feature: 'answer_generation',
      operation: 'text_generation',
      provider: 'openai',
      model: 'gpt-test',
      outcome: 'succeeded',
      usage: {
        measurementSource: 'provider_reported',
        inputTokens: 10,
        outputTokens: 5,
        totalTokens: 15,
      },
      startedAt,
      completedAt,
    });
    await service.record({
      attemptId: randomUUID(),
      correlationId: 'corr-b',
      userId,
      feature: 'translation',
      operation: 'translation',
      provider: 'openai',
      model: 'gpt-test',
      outcome: 'failed',
      usage: { measurementSource: 'unavailable' },
      startedAt,
      completedAt,
    });

    const summary = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/usage/summary',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(summary.statusCode).toBe(200);
    const data = summary.json().data.summary;
    expect(data.eventCount).toBe(2);
    expect(data.succeededCount).toBe(1);
    expect(data.failedCount).toBe(1);
    expect(data.eventsWithProviderReportedUsage).toBe(1);
    expect(data.eventsWithoutUsageMetadata).toBe(1);
    expect(data.inputTokensSum).toBe(10);
    expect(data.totalTokensSum).toBe(15);
    expect(data.note).toMatch(/unavailable/i);

    const other = await authCookie(`other.${unique}@example.com`);
    const leak = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/usage/summary',
      headers: { cookie: other.cookie, origin: 'http://localhost:3000' },
    });
    expect(leak.statusCode).toBe(200);
    expect(leak.json().data.summary.eventCount).toBe(0);
  });
});
