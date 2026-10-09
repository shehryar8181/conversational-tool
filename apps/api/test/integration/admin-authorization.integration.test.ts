import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import {
  AdminUsersRepository,
  adminUsers,
  bootstrapInitialAdmin,
  ensureMigratedTestDatabase,
  truncateAllTables,
  users,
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

describe('Admin authorization (M9)', () => {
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
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3002',
      },
      payload: { email, password: PASSWORD, name: 'Admin Candidate' },
    });
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  async function grantRole(email: string, role: 'SUPER_ADMIN' | 'ADMIN' | 'SUPPORT' | 'ANALYST') {
    const [user] = await database.db.select().from(users).where(eq(users.email, email)).limit(1);
    expect(user).toBeTruthy();
    await database.db.update(users).set({ emailVerified: true }).where(eq(users.id, user!.id));
    const repo = new AdminUsersRepository(database.db);
    return repo.create({ userId: user!.id, role, status: 'ACTIVE' });
  }

  it('rejects anonymous admin me requests', async () => {
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/me',
    });
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects authenticated non-admins', async () => {
    const email = emailFor('customer');
    const cookie = await registerAndSignIn(email);
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/me',
      headers: { cookie, origin: 'http://localhost:3002' },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('FORBIDDEN');
    expect(response.body).not.toMatch(/SUPER_ADMIN|admin_users/i);
  });

  it('allows active roles and returns server-resolved permissions', async () => {
    for (const role of ['SUPER_ADMIN', 'ADMIN', 'SUPPORT', 'ANALYST'] as const) {
      await truncateAllTables(database);
      const email = emailFor(role.toLowerCase());
      const cookie = await registerAndSignIn(email);
      await grantRole(email, role);

      const response = await app().app.inject({
        method: 'GET',
        url: '/api/v1/admin/me',
        headers: {
          cookie,
          origin: 'http://localhost:3002',
          'x-admin-role': 'SUPER_ADMIN',
          'x-user-id': '00000000-0000-4000-8000-000000000099',
        },
      });
      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.data.admin.role).toBe(role);
      expect(body.data.admin.permissions).toContain('admin:access');
      expect(body.data.user.email).toBe(email);
      expect(body.data.user.id).not.toBe('00000000-0000-4000-8000-000000000099');
      expect(response.body).not.toMatch(/password|session_token|BETTER_AUTH_SECRET/i);
    }
  });

  it('rejects suspended admins', async () => {
    const email = emailFor('suspended');
    const cookie = await registerAndSignIn(email);
    const grant = await grantRole(email, 'ADMIN');
    await new AdminUsersRepository(database.db).updateStatus(grant.id, { status: 'SUSPENDED' });

    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/me',
      headers: { cookie, origin: 'http://localhost:3002' },
    });
    expect(response.statusCode).toBe(403);
  });

  it('rejects disabled users with an admin grant', async () => {
    const email = emailFor('disabled-admin');
    const cookie = await registerAndSignIn(email);
    await grantRole(email, 'ADMIN');
    await database.db.update(users).set({ status: 'DISABLED' }).where(eq(users.email, email));

    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/me',
      headers: { cookie, origin: 'http://localhost:3002' },
    });
    // Session/account eligibility may reject before admin grant evaluation (401),
    // or admin resolution may return FORBIDDEN (403). Either denies access.
    expect([401, 403]).toContain(response.statusCode);
  });

  it('rejects soft-deleted users with an admin grant', async () => {
    const email = emailFor('deleted-admin');
    const cookie = await registerAndSignIn(email);
    await grantRole(email, 'ADMIN');
    await database.db.update(users).set({ deletedAt: new Date() }).where(eq(users.email, email));

    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/me',
      headers: { cookie, origin: 'http://localhost:3002' },
    });
    expect([401, 403]).toContain(response.statusCode);
  });

  it('rejects revoked sessions', async () => {
    const email = emailFor('revoked');
    const cookie = await registerAndSignIn(email);
    await grantRole(email, 'SUPER_ADMIN');

    await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-out`,
      headers: { cookie, origin: 'http://localhost:3002' },
    });

    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/me',
      headers: { cookie, origin: 'http://localhost:3002' },
    });
    expect(response.statusCode).toBe(401);
  });

  it('keeps customer /me accessible without admin middleware', async () => {
    const email = emailFor('customer-me');
    const cookie = await registerAndSignIn(email);
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data.email).toBe(email);
  });

  it('bootstrap grants are visible to admin me', async () => {
    const email = emailFor('bootstrapped');
    const cookie = await registerAndSignIn(email);
    await database.db.update(users).set({ emailVerified: true }).where(eq(users.email, email));
    await bootstrapInitialAdmin(database.db, {
      email,
      confirm: true,
      environment: 'test',
    });

    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/me',
      headers: { cookie, origin: 'http://localhost:3002' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().data.admin.role).toBe('SUPER_ADMIN');
    const grants = await database.db.select().from(adminUsers);
    expect(grants).toHaveLength(1);
  });
});
