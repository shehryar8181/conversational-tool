import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import {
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

describe('Account, workspaces, devices, sessions (M7)', () => {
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

  function emailFor(label: string): string {
    return `${label}.${unique}@example.com`;
  }

  async function register(email: string, name = 'Test User') {
    return app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name },
    });
  }

  async function signIn(email: string) {
    return app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-in/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD },
    });
  }

  async function authCookie(email: string): Promise<string> {
    const signup = await register(email);
    expect(signup.statusCode).toBe(200);
    return cookieHeader(signup.headers['set-cookie']);
  }

  it('rejects anonymous access to protected account routes', async () => {
    for (const url of [
      '/api/v1/me',
      '/api/v1/me/workspaces',
      '/api/v1/me/sessions',
      '/api/v1/devices',
    ]) {
      const response = await app().app.inject({ method: 'GET', url });
      expect(response.statusCode).toBe(401);
      expect(response.json().error.code).toBe('UNAUTHENTICATED');
    }
  });

  it('returns and updates the authenticated profile with allowlisted fields only', async () => {
    const cookie = await authCookie(emailFor('profile'));

    const me = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(me.statusCode).toBe(200);
    const profile = me.json().data;
    expect(profile.email).toContain('profile.');
    expect(profile).not.toHaveProperty('password');
    expect(profile).not.toHaveProperty('status');
    expect(profile).not.toHaveProperty('deletedAt');

    const patched = await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        displayName: '  Ada Lovelace  ',
        avatarUrl: 'https://cdn.example.com/ada.png',
        email: 'attacker@example.com',
        status: 'DISABLED',
        deletedAt: new Date().toISOString(),
        password: 'FAKE_PASSWORD_hack',
      },
    });
    expect(patched.statusCode).toBe(400);
    expect(patched.json().error.code).toBe('VALIDATION_ERROR');

    const ok = await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        displayName: '  Ada Lovelace  ',
        avatarUrl: 'https://cdn.example.com/ada.png',
      },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().data.displayName).toBe('Ada Lovelace');
    expect(ok.json().data.avatarUrl).toBe('https://cdn.example.com/ada.png');
    expect(ok.json().data.email).toContain('profile.');

    const cleared = await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: { avatarUrl: null },
    });
    expect(cleared.statusCode).toBe(200);
    expect(cleared.json().data.avatarUrl).toBeNull();

    const badAvatar = await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: { avatarUrl: 'javascript:alert(1)' },
    });
    expect(badAvatar.statusCode).toBe(400);
  });

  it('provisions a personal workspace and lists memberships for the caller only', async () => {
    const cookieA = await authCookie(emailFor('ws-a'));
    const cookieB = await authCookie(emailFor('ws-b'));

    const listA = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/workspaces',
      headers: { cookie: cookieA, origin: 'http://localhost:3000' },
    });
    expect(listA.statusCode).toBe(200);
    const workspacesA = listA.json().data.workspaces;
    expect(workspacesA).toHaveLength(1);
    expect(workspacesA[0].type).toBe('PERSONAL');
    expect(workspacesA[0].role).toBe('OWNER');

    const listB = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/workspaces',
      headers: { cookie: cookieB, origin: 'http://localhost:3000' },
    });
    expect(listB.json().data.workspaces[0].workspaceId).not.toBe(workspacesA[0].workspaceId);
  });

  it('registers devices idempotently and enforces ownership', async () => {
    const cookieA = await authCookie(emailFor('dev-a'));
    const cookieB = await authCookie(emailFor('dev-b'));
    const clientInstanceId = randomUUID();

    const create = await app().app.inject({
      method: 'POST',
      url: '/api/v1/devices',
      headers: {
        cookie: cookieA,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        clientInstanceId,
        name: 'Work Laptop',
        platform: 'WINDOWS',
        appVersion: '1.0.0',
      },
    });
    expect(create.statusCode).toBe(200);
    const deviceId = create.json().data.id;
    expect(create.json().data).not.toHaveProperty('clientInstanceId');
    expect(create.json().data).not.toHaveProperty('token');

    const again = await app().app.inject({
      method: 'POST',
      url: '/api/v1/devices',
      headers: {
        cookie: cookieA,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        clientInstanceId,
        name: 'Work Laptop Renamed',
        platform: 'WINDOWS',
        appVersion: '1.0.1',
      },
    });
    expect(again.statusCode).toBe(200);
    expect(again.json().data.id).toBe(deviceId);
    expect(again.json().data.name).toBe('Work Laptop Renamed');

    const foreign = await app().app.inject({
      method: 'PATCH',
      url: `/api/v1/devices/${deviceId}`,
      headers: {
        cookie: cookieB,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: { name: 'Stolen' },
    });
    expect(foreign.statusCode).toBe(404);

    const listB = await app().app.inject({
      method: 'GET',
      url: '/api/v1/devices',
      headers: { cookie: cookieB, origin: 'http://localhost:3000' },
    });
    expect(listB.json().data.devices).toHaveLength(0);

    const heartbeat = await app().app.inject({
      method: 'POST',
      url: `/api/v1/devices/${deviceId}/heartbeat`,
      headers: {
        cookie: cookieA,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: { appVersion: '1.0.2' },
    });
    expect(heartbeat.statusCode).toBe(200);
    expect(heartbeat.json().data.device.appVersion).toBe('1.0.2');

    const revoke = await app().app.inject({
      method: 'POST',
      url: `/api/v1/devices/${deviceId}/revoke`,
      headers: { cookie: cookieA, origin: 'http://localhost:3000' },
    });
    expect(revoke.statusCode).toBe(200);
    expect(revoke.json().data.status).toBe('REVOKED');

    const revokeAgain = await app().app.inject({
      method: 'POST',
      url: `/api/v1/devices/${deviceId}/revoke`,
      headers: { cookie: cookieA, origin: 'http://localhost:3000' },
    });
    expect(revokeAgain.statusCode).toBe(200);

    const reactivate = await app().app.inject({
      method: 'POST',
      url: '/api/v1/devices',
      headers: {
        cookie: cookieA,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        clientInstanceId,
        name: 'Work Laptop',
        platform: 'WINDOWS',
      },
    });
    expect(reactivate.statusCode).toBe(409);

    const afterRevokeHb = await app().app.inject({
      method: 'POST',
      url: `/api/v1/devices/${deviceId}/heartbeat`,
      headers: {
        cookie: cookieA,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {},
    });
    expect(afterRevokeHb.statusCode).toBe(404);
  });

  it('rejects invalid device registration payloads', async () => {
    const cookie = await authCookie(emailFor('dev-bad'));
    const response = await app().app.inject({
      method: 'POST',
      url: '/api/v1/devices',
      headers: {
        cookie,
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      payload: {
        clientInstanceId: 'not-a-uuid',
        name: '',
        platform: 'ANDROID',
        appVersion: 'x'.repeat(100),
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('lists sessions without tokens and supports revoke / revoke-others', async () => {
    const email = emailFor('sessions');
    const first = await register(email);
    expect(first.statusCode).toBe(200);
    const cookie1 = cookieHeader(first.headers['set-cookie']);

    const second = await signIn(email);
    expect(second.statusCode).toBe(200);
    const cookie2 = cookieHeader(second.headers['set-cookie']);

    const listed = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/sessions',
      headers: { cookie: cookie2, origin: 'http://localhost:3000' },
    });
    expect(listed.statusCode).toBe(200);
    const sessions = listed.json().data.sessions as Array<Record<string, unknown>>;
    expect(sessions.length).toBeGreaterThanOrEqual(2);
    for (const session of sessions) {
      expect(session).not.toHaveProperty('token');
      expect(JSON.stringify(session)).not.toMatch(/FAKE_SESSION|session_token/i);
    }

    const other = sessions.find((session) => session.isCurrent === false);
    expect(other).toBeTruthy();

    const revoked = await app().app.inject({
      method: 'DELETE',
      url: `/api/v1/me/sessions/${other!.id as string}`,
      headers: { cookie: cookie2, origin: 'http://localhost:3000' },
    });
    expect(revoked.statusCode).toBe(200);

    const third = await signIn(email);
    const cookie3 = cookieHeader(third.headers['set-cookie']);
    const fourth = await signIn(email);
    const cookie4 = cookieHeader(fourth.headers['set-cookie']);

    const revokeOthers = await app().app.inject({
      method: 'POST',
      url: '/api/v1/me/sessions/revoke-others',
      headers: { cookie: cookie4, origin: 'http://localhost:3000' },
    });
    expect(revokeOthers.statusCode).toBe(200);

    const stillCurrent = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: cookie4, origin: 'http://localhost:3000' },
    });
    expect(stillCurrent.statusCode).toBe(200);

    const oldGone = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: cookie3, origin: 'http://localhost:3000' },
    });
    expect(oldGone.statusCode).toBe(401);

    void cookie1;
  });

  it('blocks disabled and soft-deleted accounts from protected routes', async () => {
    const email = emailFor('disabled');
    const cookie = await authCookie(email);

    const [row] = await database.db.select().from(users).where(eq(users.email, email)).limit(1);
    expect(row).toBeTruthy();

    await database.db
      .update(users)
      .set({ status: 'DISABLED', updatedAt: new Date() })
      .where(eq(users.id, row!.id));

    const disabledMe = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(disabledMe.statusCode).toBe(401);

    await database.db
      .update(users)
      .set({ status: 'ACTIVE', deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, row!.id));

    const deletedMe = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(deletedMe.statusCode).toBe(401);
  });

  it('does not allow one user to revoke another user session by id', async () => {
    const cookieA = await authCookie(emailFor('iso-a'));
    const cookieB = await authCookie(emailFor('iso-b'));

    const sessionsA = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/sessions',
      headers: { cookie: cookieA, origin: 'http://localhost:3000' },
    });
    const sessionId = sessionsA.json().data.sessions[0].id as string;

    const attempt = await app().app.inject({
      method: 'DELETE',
      url: `/api/v1/me/sessions/${sessionId}`,
      headers: { cookie: cookieB, origin: 'http://localhost:3000' },
    });
    expect(attempt.statusCode).toBe(404);

    const stillA = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: cookieA, origin: 'http://localhost:3000' },
    });
    expect(stillA.statusCode).toBe(200);
  });
});
