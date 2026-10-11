import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import { ensureMigratedTestDatabase, truncateAllTables, type DatabaseHandle } from '@project/db';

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

describe('Professional profile (M19)', () => {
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
      payload: { email, password: PASSWORD, name: 'Profile User' },
    });
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  it('rejects unauthenticated profile access', async () => {
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/professional-profile',
    });
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe('UNAUTHENTICATED');
  });

  it('returns absence payload when no profile exists and defaults personalization off', async () => {
    const cookie = await authCookie(`none.${unique}@example.com`);
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/professional-profile',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data).toEqual({
      profile: null,
      personalizationEnabled: false,
    });
  });

  it('creates, updates, and deletes the owner profile only', async () => {
    const cookieA = await authCookie(`owner.${unique}@example.com`);
    const cookieB = await authCookie(`other.${unique}@example.com`);

    const created = await app().app.inject({
      method: 'PUT',
      url: '/api/v1/me/professional-profile',
      headers: {
        cookie: cookieA,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        professionalSummary: 'Realtime engineer',
        currentRole: 'Senior Engineer',
        skills: ['TypeScript'],
        personalizationEnabled: false,
      },
    });
    expect(created.statusCode).toBe(200);
    expect(created.json().data.profile.currentRole).toBe('Senior Engineer');
    expect(created.json().data.profile.personalizationEnabled).toBe(false);

    const otherView = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/professional-profile',
      headers: { cookie: cookieB, origin: 'http://localhost:3000' },
    });
    expect(otherView.statusCode).toBe(200);
    expect(otherView.json().data.profile).toBeNull();

    const enabled = await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me/professional-profile/personalization',
      headers: {
        cookie: cookieA,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: { personalizationEnabled: true },
    });
    expect(enabled.statusCode).toBe(200);
    expect(enabled.json().data.profile.personalizationEnabled).toBe(true);

    const deleted = await app().app.inject({
      method: 'DELETE',
      url: '/api/v1/me/professional-profile',
      headers: { cookie: cookieA, origin: 'http://localhost:3000' },
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json().data.deleted).toBe(true);

    const afterDelete = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/professional-profile',
      headers: { cookie: cookieA, origin: 'http://localhost:3000' },
    });
    expect(afterDelete.json().data.profile).toBeNull();
  });

  it('rejects oversized skills lists without exposing database internals', async () => {
    const cookie = await authCookie(`oversized.${unique}@example.com`);
    const response = await app().app.inject({
      method: 'PUT',
      url: '/api/v1/me/professional-profile',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        skills: Array.from({ length: 30 }, (_, index) => `Skill ${index}`),
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(response.json())).not.toMatch(/sql|postgres|constraint/i);
  });

  it('ignores client-supplied ownership fields', async () => {
    const cookie = await authCookie(`ownership.${unique}@example.com`);
    const response = await app().app.inject({
      method: 'PUT',
      url: '/api/v1/me/professional-profile',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        currentRole: 'Engineer',
        userId: '00000000-0000-4000-8000-000000000099',
        id: '00000000-0000-4000-8000-000000000088',
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });
});
