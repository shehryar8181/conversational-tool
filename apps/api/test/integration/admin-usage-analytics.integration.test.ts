import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import {
  bootstrapInitialAdmin,
  ensureMigratedTestDatabase,
  truncateAllTables,
  users,
  type DatabaseHandle,
} from '@project/db';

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

describe('Admin AI usage analytics (M43)', () => {
  let database: DatabaseHandle;
  let bundle: TestAppBundle | undefined;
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
    unique += 1;
    bundle = await buildTestApp({
      database,
      redisService: stubRedis(),
      queueService: stubQueue(),
      connectInfrastructure: false,
      emailSender: new FakeEmailSender(),
      authConfig: {
        requireEmailVerification: false,
        emailDeliveryEnabled: true,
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

  function emailFor(label: string): string {
    return `${label}.${unique}@example.com`;
  }

  async function registerAndSignIn(email: string) {
    const signup = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      payload: { email, password: PASSWORD, name: 'Test User' },
    });
    expect(signup.statusCode).toBeLessThan(400);
    const signIn = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-in/email`,
      payload: { email, password: PASSWORD },
    });
    expect(signIn.statusCode).toBeLessThan(400);
    return cookieHeader(signIn.headers['set-cookie']);
  }

  async function bootstrapSuperAdmin(email: string): Promise<string> {
    const cookie = await registerAndSignIn(email);
    await database.db.update(users).set({ emailVerified: true }).where(eq(users.email, email));
    await bootstrapInitialAdmin(database.db, {
      email,
      confirm: true,
      environment: 'test',
    });
    return cookie;
  }

  it('rejects unauthenticated and non-admin analytics access', async () => {
    const anonymous = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/usage/summary?preset=7d',
    });
    expect(anonymous.statusCode).toBe(401);

    const customerCookie = await registerAndSignIn(emailFor('customer'));
    const forbidden = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/usage/summary?preset=7d',
      headers: { cookie: customerCookie },
    });
    expect(forbidden.statusCode).toBe(403);
  });

  it('aggregates attempts, preserves unavailable tokens, and supports breakdowns', async () => {
    const adminEmail = emailFor('analyst');
    const adminCookie = await bootstrapSuperAdmin(adminEmail);

    const customerEmail = emailFor('metered');
    await registerAndSignIn(customerEmail);
    const [customer] = await database.db
      .select()
      .from(users)
      .where(eq(users.email, customerEmail))
      .limit(1);
    expect(customer).toBeTruthy();

    const service = new UsageMeteringService({
      db: app().app.appContext.database.db,
      logger: app().app.appContext.logger,
    });

    const now = new Date();
    const earlier = new Date(now.getTime() - 60_000);
    await service.record({
      attemptId: randomUUID(),
      correlationId: 'corr-1',
      userId: customer!.id,
      feature: 'answer_generation',
      operation: 'text_generation',
      provider: 'openai',
      model: 'gpt-primary',
      outcome: 'failed',
      usage: { measurementSource: 'unavailable' },
      startedAt: earlier,
      completedAt: earlier,
    });
    await service.record({
      attemptId: randomUUID(),
      correlationId: 'corr-1',
      userId: customer!.id,
      feature: 'answer_generation',
      operation: 'text_generation',
      provider: 'anthropic',
      model: 'claude-fallback',
      outcome: 'succeeded',
      usage: {
        measurementSource: 'provider_reported',
        inputTokens: 20,
        outputTokens: 8,
        totalTokens: 28,
      },
      startedAt: earlier,
      completedAt: now,
    });

    const summaryResponse = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/usage/summary?preset=7d',
      headers: { cookie: adminCookie },
    });
    expect(summaryResponse.statusCode, JSON.stringify(summaryResponse.json())).toBe(200);
    const summaryBody = summaryResponse.json() as {
      data: {
        interval: string;
        summary: {
          attemptCount: number;
          succeededCount: number;
          failedCount: number;
          eventsWithProviderReportedUsage: number;
          eventsWithoutUsageMetadata: number;
          inputTokensSum: number | null;
          outputTokensSum: number | null;
          avgLatencyMs: number | null;
        };
        definitions: { cost: string };
      };
    };
    expect(summaryBody.data.interval).toBe('[from, to)');
    expect(summaryBody.data.summary.attemptCount).toBe(2);
    expect(summaryBody.data.summary.succeededCount).toBe(1);
    expect(summaryBody.data.summary.failedCount).toBe(1);
    expect(summaryBody.data.summary.eventsWithProviderReportedUsage).toBe(1);
    expect(summaryBody.data.summary.eventsWithoutUsageMetadata).toBe(1);
    expect(summaryBody.data.summary.inputTokensSum).toBe(20);
    expect(summaryBody.data.summary.outputTokensSum).toBe(8);
    expect(summaryBody.data.summary.avgLatencyMs).not.toBeNull();
    expect(summaryBody.data.definitions.cost).toMatch(/not supported/i);
    expect(JSON.stringify(summaryBody)).not.toMatch(/prompt|transcript|api[_-]?key/i);

    const breakdown = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/usage/breakdown?preset=7d&groupBy=provider',
      headers: { cookie: adminCookie },
    });
    expect(breakdown.statusCode).toBe(200);
    const breakdownBody = breakdown.json() as {
      data: { rows: Array<{ key: string; attemptCount: number }> };
    };
    expect(breakdownBody.data.rows).toHaveLength(2);
    expect(breakdownBody.data.rows.map((row) => row.key).sort()).toEqual([
      'anthropic',
      'openai',
    ]);

    const timeseries = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/usage/timeseries?preset=7d',
      headers: { cookie: adminCookie },
    });
    expect(timeseries.statusCode).toBe(200);
    const seriesBody = timeseries.json() as {
      data: { bucket: string; points: Array<{ attemptCount: number }> };
    };
    expect(seriesBody.data.bucket).toBe('day');
    expect(seriesBody.data.points.reduce((sum, point) => sum + point.attemptCount, 0)).toBe(2);

    const filtered = await app().app.inject({
      method: 'GET',
      url: `/api/v1/admin/usage/summary?preset=7d&userId=${customer!.id}&outcome=succeeded`,
      headers: { cookie: adminCookie },
    });
    expect(filtered.statusCode).toBe(200);
    expect(filtered.json().data.summary.attemptCount).toBe(1);
    expect(filtered.json().data.summary.inputTokensSum).toBe(20);
  });

  it('rejects invalid custom ranges', async () => {
    const adminCookie = await bootstrapSuperAdmin(emailFor('range'));
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/usage/summary?preset=custom&from=2026-10-12T00:00:00.000Z&to=2026-10-01T00:00:00.000Z',
      headers: { cookie: adminCookie },
    });
    expect(response.statusCode).toBe(400);
  });
});
