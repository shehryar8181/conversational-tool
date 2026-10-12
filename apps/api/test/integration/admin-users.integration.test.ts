import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import {
  bootstrapInitialAdmin,
  ensureMigratedTestDatabase,
  truncateAllTables,
  users,
  UsersRepository,
  type DatabaseHandle,
} from '@project/db';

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

describe('Admin user management (M42)', () => {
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

  it('rejects unauthenticated and non-admin directory access', async () => {
    const anonymous = await app().app.inject({ method: 'GET', url: '/api/v1/admin/users' });
    expect(anonymous.statusCode).toBe(401);

    const customerCookie = await registerAndSignIn(emailFor('customer'));
    const forbidden = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/users',
      headers: { cookie: customerCookie },
    });
    expect(forbidden.statusCode).toBe(403);
  });

  it('lists users, disables an account, and blocks subsequent auth', async () => {
    const adminEmail = emailFor('admin');
    const adminCookie = await registerAndSignIn(adminEmail);
    await database.db
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.email, adminEmail));
    await bootstrapInitialAdmin(database.db, {
      email: adminEmail,
      confirm: true,
      environment: 'test',
    });

    const targetEmail = emailFor('target');
    const targetCookie = await registerAndSignIn(targetEmail);
    const usersRepo = new UsersRepository(database.db);
    const target = await usersRepo.findActiveByEmail(targetEmail);
    expect(target).not.toBeNull();

    const list = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/users?q=target&page=1&pageSize=20',
      headers: { cookie: adminCookie },
    });
    expect(list.statusCode).toBe(200);
    const listBody = list.json() as {
      data: { users: Array<{ id: string; email: string }>; total: number };
    };
    expect(listBody.data.users.some((row) => row.email === targetEmail)).toBe(true);

    const detail = await app().app.inject({
      method: 'GET',
      url: `/api/v1/admin/users/${target!.id}`,
      headers: { cookie: adminCookie },
    });
    expect(detail.statusCode).toBe(200);
    expect(JSON.stringify(detail.json())).not.toMatch(/password|token|secret/i);

    const disable = await app().app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${target!.id}/status`,
      headers: { cookie: adminCookie },
      payload: {
        status: 'DISABLED',
        expectedStatus: 'ACTIVE',
        revokeSessions: true,
      },
    });
    expect(disable.statusCode).toBe(200);

    const me = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: targetCookie },
    });
    expect(me.statusCode).toBe(401);

    const signInAgain = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-in/email`,
      payload: { email: targetEmail, password: PASSWORD },
    });
    expect(signInAgain.statusCode).toBe(403);
  });

  it('prevents self-status changes and allows reactivation', async () => {
    const adminEmail = emailFor('admin2');
    const adminCookie = await registerAndSignIn(adminEmail);
    await database.db
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.email, adminEmail));
    const bootstrap = await bootstrapInitialAdmin(database.db, {
      email: adminEmail,
      confirm: true,
      environment: 'test',
    });
    const adminUserId = bootstrap.userId;

    const selfDisable = await app().app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${adminUserId}/status`,
      headers: { cookie: adminCookie },
      payload: { status: 'DISABLED', expectedStatus: 'ACTIVE' },
    });
    expect(selfDisable.statusCode).toBe(403);

    const targetEmail = emailFor('reactivate');
    await registerAndSignIn(targetEmail);
    const target = await new UsersRepository(database.db).findActiveByEmail(targetEmail);

    const disable = await app().app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${target!.id}/status`,
      headers: { cookie: adminCookie },
      payload: { status: 'DISABLED', expectedStatus: 'ACTIVE' },
    });
    expect(disable.statusCode).toBe(200);

    const enable = await app().app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${target!.id}/status`,
      headers: { cookie: adminCookie },
      payload: { status: 'ACTIVE', expectedStatus: 'DISABLED', revokeSessions: false },
    });
    expect(enable.statusCode).toBe(200);

    const signIn = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-in/email`,
      payload: { email: targetEmail, password: PASSWORD },
    });
    expect(signIn.statusCode).toBeLessThan(400);
  });
});
