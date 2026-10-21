import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import { TEST_RESTRICTED_ENTITLEMENT_POLICY } from '@project/billing';
import {
  EntitlementAssignmentsRepository,
  ensureMigratedTestDatabase,
  truncateAllTables,
  type DatabaseHandle,
} from '@project/db';

import { QuotaAdmissionService } from '../../src/modules/entitlements/quota-admission-service.js';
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

describe('Entitlements and quotas (M38)', () => {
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
      payload: { email, password: PASSWORD, name: 'Quota User' },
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

  it('returns default entitlements for authenticated users', async () => {
    const { cookie } = await authCookie(`ent.${unique}@example.com`);
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/entitlements',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(response.statusCode).toBe(200);
    const data = response.json().data;
    expect(data.policyKey).toBe('default');
    expect(data.quotas).toEqual([]);
    expect(data.capabilities.every((c: { allowed: boolean }) => c.allowed)).toBe(true);
  });

  it('rejects unauthenticated entitlement reads', async () => {
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/entitlements',
    });
    expect(response.statusCode).toBe(401);
  });

  it('enforces capability denial and concurrent request quotas atomically', async () => {
    const { userId } = await authCookie(`quota.${unique}@example.com`);
    const assignments = new EntitlementAssignmentsRepository(app().app.appContext.database.db);
    await assignments.upsertAssignment({
      userId,
      policyKey: TEST_RESTRICTED_ENTITLEMENT_POLICY.key,
      source: 'test',
    });

    const admission = new QuotaAdmissionService({
      db: app().app.appContext.database.db,
      logger: app().app.appContext.logger,
    });

    await expect(
      admission.admit({
        userId,
        feature: 'resume_extraction',
        operation: 'structured_extraction',
        attemptId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'ENTITLEMENT_DENIED' });

    const first = await admission.admit({
      userId,
      feature: 'answer_generation',
      operation: 'text_generation',
      attemptId: randomUUID(),
      reservedOutputTokens: 100,
    });
    expect(first.reserved).toBe(true);

    const second = await admission.admit({
      userId,
      feature: 'answer_generation',
      operation: 'text_generation',
      attemptId: randomUUID(),
      reservedOutputTokens: 100,
    });
    expect(second.reserved).toBe(true);

    // Limit is 2 request attempts / day — third concurrent admission must fail.
    const racing = await Promise.allSettled([
      admission.admit({
        userId,
        feature: 'answer_generation',
        operation: 'text_generation',
        attemptId: randomUUID(),
        reservedOutputTokens: 100,
      }),
      admission.admit({
        userId,
        feature: 'question_detection',
        operation: 'classification',
        attemptId: randomUUID(),
        reservedOutputTokens: 50,
      }),
    ]);
    const rejected = racing.filter((r) => r.status === 'rejected');
    expect(rejected.length).toBeGreaterThanOrEqual(1);
    const quotaErrors = rejected.filter(
      (r) =>
        r.status === 'rejected' &&
        r.reason &&
        typeof r.reason === 'object' &&
        'code' in r.reason &&
        (r.reason as { code: string }).code === 'QUOTA_EXCEEDED',
    );
    expect(quotaErrors.length).toBeGreaterThanOrEqual(1);
  });

  it('is idempotent for the same attemptId', async () => {
    const { userId } = await authCookie(`idem.${unique}@example.com`);
    const assignments = new EntitlementAssignmentsRepository(app().app.appContext.database.db);
    await assignments.upsertAssignment({
      userId,
      policyKey: TEST_RESTRICTED_ENTITLEMENT_POLICY.key,
      source: 'test',
    });
    const admission = new QuotaAdmissionService({
      db: app().app.appContext.database.db,
      logger: app().app.appContext.logger,
    });
    const attemptId = randomUUID();
    const a = await admission.admit({
      userId,
      feature: 'answer_generation',
      operation: 'text_generation',
      attemptId,
      reservedOutputTokens: 10,
    });
    const b = await admission.admit({
      userId,
      feature: 'answer_generation',
      operation: 'text_generation',
      attemptId,
      reservedOutputTokens: 10,
    });
    expect(a.attemptId).toBe(b.attemptId);
  });

  it('admits exactly one of many concurrent contenders for the last quota unit', async () => {
    const { userId } = await authCookie(`lastslot.${unique}@example.com`);
    const assignments = new EntitlementAssignmentsRepository(app().app.appContext.database.db);
    await assignments.upsertAssignment({
      userId,
      policyKey: TEST_RESTRICTED_ENTITLEMENT_POLICY.key,
      source: 'test',
    });

    // Consume all but one request attempt (policy limit is 2 / day).
    const admission = new QuotaAdmissionService({
      db: app().app.appContext.database.db,
      logger: app().app.appContext.logger,
    });
    await admission.admit({
      userId,
      feature: 'answer_generation',
      operation: 'text_generation',
      attemptId: randomUUID(),
      reservedOutputTokens: 10,
    });

    const racing = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        admission.admit({
          userId,
          feature: 'answer_generation',
          operation: 'text_generation',
          attemptId: randomUUID(),
          reservedOutputTokens: 10,
        }),
      ),
    );

    const admitted = racing.filter((result) => result.status === 'fulfilled');
    const exceeded = racing.filter(
      (result) =>
        result.status === 'rejected' &&
        result.reason &&
        typeof result.reason === 'object' &&
        'code' in result.reason &&
        (result.reason as { code: string }).code === 'QUOTA_EXCEEDED',
    );
    expect(admitted).toHaveLength(1);
    expect(exceeded).toHaveLength(5);
  });

  it('ignores client-supplied forged userId on entitlement reads', async () => {
    const a = await authCookie(`forge.a.${unique}@example.com`);
    const b = await authCookie(`forge.b.${unique}@example.com`);
    const assignments = new EntitlementAssignmentsRepository(app().app.appContext.database.db);
    await assignments.upsertAssignment({
      userId: a.userId,
      policyKey: TEST_RESTRICTED_ENTITLEMENT_POLICY.key,
      source: 'test',
    });

    const response = await app().app.inject({
      method: 'GET',
      url: `/api/v1/me/entitlements?userId=${a.userId}`,
      headers: { cookie: b.cookie, origin: 'http://localhost:3000' },
    });
    expect(response.statusCode).toBe(200);
    const data = response.json().data;
    // B must see B's default policy, not A's restricted assignment via query tampering.
    expect(data.policyKey).toBe('default');
  });
});
