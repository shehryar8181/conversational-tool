import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import {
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

describe('Admin audit and support (M44)', () => {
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

  it('rejects unauthenticated and non-admin audit access', async () => {
    const anonymous = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit/events',
    });
    expect(anonymous.statusCode).toBe(401);

    const customerCookie = await registerAndSignIn(emailFor('customer'));
    const forbidden = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit/events',
      headers: { cookie: customerCookie },
    });
    expect(forbidden.statusCode).toBe(403);
  });

  it('lists bootstrap audit events and support diagnostics without secrets', async () => {
    const adminEmail = emailFor('admin');
    const adminCookie = await bootstrapSuperAdmin(adminEmail);

    const targetEmail = emailFor('target');
    await registerAndSignIn(targetEmail);
    const [target] = await database.db
      .select()
      .from(users)
      .where(eq(users.email, targetEmail))
      .limit(1);
    expect(target).toBeTruthy();

    const list = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit/events?view=all&pageSize=50',
      headers: { cookie: adminCookie },
    });
    expect(list.statusCode).toBe(200);
    const listBody = list.json() as {
      data: { events: Array<{ action: string; metadata: Record<string, unknown> }>; total: number };
    };
    expect(listBody.data.total).toBeGreaterThan(0);
    expect(listBody.data.events.some((event) => event.action === 'admin.bootstrap.completed')).toBe(
      true,
    );
    expect(JSON.stringify(listBody)).not.toMatch(/password|sessionToken|apiKey|Bearer /i);

    const status = await app().app.inject({
      method: 'POST',
      url: `/api/v1/admin/users/${target!.id}/status`,
      headers: { cookie: adminCookie },
      payload: {
        status: 'DISABLED',
        expectedStatus: 'ACTIVE',
        revokeSessions: true,
      },
    });
    expect(status.statusCode).toBe(200);

    const filtered = await app().app.inject({
      method: 'GET',
      url: `/api/v1/admin/audit/events?action=admin.user.status.changed&targetId=${target!.id}`,
      headers: { cookie: adminCookie },
    });
    expect(filtered.statusCode).toBe(200);
    expect(filtered.json().data.events.length).toBeGreaterThanOrEqual(1);

    const support = await app().app.inject({
      method: 'GET',
      url: `/api/v1/admin/support/users/${target!.id}`,
      headers: { cookie: adminCookie },
    });
    expect(support.statusCode).toBe(200);
    const supportBody = support.json() as {
      data: {
        account: { status: string };
        explanations: string[];
        recentSecurityEvents: Array<{ action: string }>;
      };
    };
    expect(supportBody.data.account.status).toBe('DISABLED');
    expect(supportBody.data.explanations.some((item) => /disabled/i.test(item))).toBe(true);
    expect(
      supportBody.data.recentSecurityEvents.some(
        (event) => event.action === 'admin.user.status.changed',
      ),
    ).toBe(true);
    expect(JSON.stringify(supportBody)).not.toMatch(
      /"password"|"refreshToken"|"sessionToken"|"apiKey"/i,
    );

    const viewed = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit/events?action=admin.support.diagnostics.viewed',
      headers: { cookie: adminCookie },
    });
    expect(viewed.statusCode).toBe(200);
    expect(viewed.json().data.events.length).toBeGreaterThanOrEqual(1);
  });

  it('rejects invalid audit filters', async () => {
    const adminCookie = await bootstrapSuperAdmin(emailFor('filters'));
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit/events?action=invented.action',
      headers: { cookie: adminCookie },
    });
    expect(response.statusCode).toBe(400);
  });
});
