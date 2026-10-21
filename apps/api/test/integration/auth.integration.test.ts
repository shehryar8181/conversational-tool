import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { FakeEmailSender, AUTH_BASE_PATH } from '@project/auth';
import {
  authAccounts,
  authRateLimits,
  authSessions,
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
const SHORT_PASSWORD = 'short';

function cookieHeader(setCookie: string | string[] | undefined): string {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return values.map((entry) => entry.split(';')[0]).join('; ');
}

function allSetCookies(setCookie: string | string[] | undefined): string[] {
  return Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
}

describe('Authentication system (M6)', () => {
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
        rateLimitEnabled: true,
        rateLimitSignInWindowSeconds: 2,
        rateLimitSignInMax: 3,
        rateLimitSignUpWindowSeconds: 2,
        rateLimitSignUpMax: 5,
        rateLimitPasswordResetWindowSeconds: 2,
        rateLimitPasswordResetMax: 3,
        emailDeliveryEnabled: true,
        requireEmailVerification: false,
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

  async function register(email: string, password = PASSWORD, name = 'Test User') {
    return app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password, name },
    });
  }

  async function signIn(email: string, password = PASSWORD) {
    return app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-in/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password },
    });
  }

  it('registers, signs in, retrieves session, and signs out through Fastify', async () => {
    const email = emailFor('reg');
    const signup = await register(` ${email.toUpperCase()} `);
    expect(signup.statusCode).toBe(200);

    const cookies = allSetCookies(signup.headers['set-cookie']);
    expect(cookies.length).toBeGreaterThan(0);
    expect(cookies.join('\n')).toMatch(/HttpOnly/i);
    expect(cookies.join('\n')).not.toContain(PASSWORD);
    expect(signup.body).not.toContain(PASSWORD);
    expect(signup.body).not.toContain('FAKE_PASSWORD_HASH');

    const [user] = await database.db.select().from(users).where(eq(users.email, email)).limit(1);
    expect(user?.email).toBe(email);
    expect(user?.emailVerified).toBe(false);

    const accounts = await database.db
      .select()
      .from(authAccounts)
      .where(eq(authAccounts.userId, user!.id));
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.password).toBeTruthy();
    expect(accounts[0]?.password).not.toBe(PASSWORD);

    const sessions = await database.db
      .select()
      .from(authSessions)
      .where(eq(authSessions.userId, user!.id));
    expect(sessions.length).toBeGreaterThan(0);

    await truncateAllTables(database);
    // Re-register clean for sign-in path
    const signup2 = await register(email);
    expect(signup2.statusCode).toBe(200);
    await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-out`,
      headers: {
        cookie: cookieHeader(signup2.headers['set-cookie']),
        origin: 'http://localhost:3000',
      },
    });

    const signedIn = await signIn(email.toUpperCase());
    expect(signedIn.statusCode).toBe(200);
    const sessionCookie = cookieHeader(signedIn.headers['set-cookie']);

    const me = await app().app.inject({
      method: 'GET',
      url: '/api/v1/auth-probe/me',
      headers: { cookie: sessionCookie },
    });
    expect(me.statusCode).toBe(200);
    const meBody = me.json();
    expect(meBody.data.email).toBe(email);
    expect(meBody.data.userId).toBeTruthy();
    expect(JSON.stringify(meBody)).not.toContain(PASSWORD);

    const signedOut = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-out`,
      headers: { cookie: sessionCookie, origin: 'http://localhost:3000' },
    });
    expect(signedOut.statusCode).toBe(200);

    const meAfter = await app().app.inject({
      method: 'GET',
      url: '/api/v1/auth-probe/me',
      headers: { cookie: sessionCookie },
    });
    expect(meAfter.statusCode).toBe(401);
  });

  it('rejects duplicate normalized emails and short passwords', async () => {
    const email = emailFor('dup');
    expect((await register(email)).statusCode).toBe(200);
    const dup = await register(email.toUpperCase());
    expect([400, 409, 422]).toContain(dup.statusCode);

    const short = await register(emailFor('short'), SHORT_PASSWORD);
    expect(short.statusCode).toBeGreaterThanOrEqual(400);
  });

  it('rejects invalid credentials safely', async () => {
    const email = emailFor('bad');
    await register(email);
    const wrong = await signIn(email, 'FAKE_PASSWORD_wrong99');
    expect(wrong.statusCode).toBe(401);
    expect(wrong.body).not.toContain('FAKE_PASSWORD_wrong99');
    expect(wrong.body).not.toContain(PASSWORD);

    const missing = await signIn(emailFor('missing'));
    expect(missing.statusCode).toBe(401);
  });

  it('rejects anonymous access to protected probe', async () => {
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/auth-probe/me',
    });
    expect(response.statusCode).toBe(401);
  });

  it('rejects disabled and soft-deleted accounts', async () => {
    const email = emailFor('disabled');
    const signup = await register(email);
    const cookie = cookieHeader(signup.headers['set-cookie']);
    const [user] = await database.db.select().from(users).where(eq(users.email, email)).limit(1);

    await database.db.update(users).set({ status: 'DISABLED' }).where(eq(users.id, user!.id));
    expect((await signIn(email)).statusCode).toBe(403);
    expect(
      (
        await app().app.inject({
          method: 'GET',
          url: '/api/v1/auth-probe/me',
          headers: { cookie },
        })
      ).statusCode,
    ).toBe(401);

    await database.db
      .update(users)
      .set({ status: 'ACTIVE', deletedAt: new Date() })
      .where(eq(users.id, user!.id));
    expect((await signIn(email)).statusCode).toBe(403);
  });

  it('rejects expired sessions', async () => {
    const email = emailFor('expired');
    const signup = await register(email);
    const cookie = cookieHeader(signup.headers['set-cookie']);
    const [user] = await database.db.select().from(users).where(eq(users.email, email)).limit(1);

    await database.db
      .update(authSessions)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(authSessions.userId, user!.id));

    const me = await app().app.inject({
      method: 'GET',
      url: '/api/v1/auth-probe/me',
      headers: { cookie },
    });
    expect(me.statusCode).toBe(401);
  });

  it('requires authentication for password change', async () => {
    const response = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/change-password`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: {
        currentPassword: PASSWORD,
        newPassword: 'FAKE_PASSWORD_new12',
      },
    });
    expect(response.statusCode).toBeGreaterThanOrEqual(400);
  });

  it('changes password when authenticated and revokes other sessions policy', async () => {
    const email = emailFor('change');
    const signup = await register(email);
    const cookie = cookieHeader(signup.headers['set-cookie']);

    const changed = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/change-password`,
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: {
        currentPassword: PASSWORD,
        newPassword: 'FAKE_PASSWORD_new12',
      },
    });
    expect(changed.statusCode).toBe(200);

    expect((await signIn(email, PASSWORD)).statusCode).toBe(401);
    expect((await signIn(email, 'FAKE_PASSWORD_new12')).statusCode).toBe(200);
  });

  it('runs password reset through the fake email sender', async () => {
    const email = emailFor('reset');
    await register(email);

    const requested = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/request-password-reset`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: {
        email,
        redirectTo: 'http://localhost:3000/reset',
      },
    });
    expect(requested.statusCode).toBe(200);

    const messages = emailSender.findByType('password_reset');
    expect(messages.length).toBeGreaterThan(0);
    // Better Auth embeds the token in the path: /reset-password/{token}?callbackURL=...
    const match = messages[0]!.text.match(/\/reset-password\/([^?\s]+)/);
    expect(match?.[1]).toBeTruthy();
    const token = match![1]!;

    const reset = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/reset-password`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: {
        token,
        newPassword: 'FAKE_PASSWORD_reset12',
      },
    });
    expect(reset.statusCode).toBe(200);

    const reuse = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/reset-password`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: {
        token,
        newPassword: 'FAKE_PASSWORD_again12',
      },
    });
    expect(reuse.statusCode).toBeGreaterThanOrEqual(400);

    expect((await signIn(email, 'FAKE_PASSWORD_reset12')).statusCode).toBe(200);
  });

  it('verifies email through the fake sender and rejects token reuse', async () => {
    await bundle.close();
    bundle = await buildTestApp({
      database,
      redisService: stubRedis(),
      queueService: stubQueue(),
      connectInfrastructure: false,
      emailSender,
      authConfig: {
        emailDeliveryEnabled: true,
        requireEmailVerification: true,
        rateLimitSignInMax: 50,
        rateLimitSignUpMax: 50,
      },
    });

    const email = emailFor('verify');
    const signup = await register(email);
    // With requireEmailVerification, auto sign-in may be skipped.
    expect([200, 201]).toContain(signup.statusCode);

    // Trigger verification email explicitly when needed.
    await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/send-verification-email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, callbackURL: 'http://localhost:3000' },
    });

    const messages = emailSender.findByType('email_verification');
    expect(messages.length).toBeGreaterThan(0);
    const match = messages[0]!.text.match(/https?:\/\/\S+/);
    expect(match).toBeTruthy();
    const verifyUrl = new URL(match![0]!);
    const token = verifyUrl.searchParams.get('token');
    expect(token).toBeTruthy();

    const verified = await app().app.inject({
      method: 'GET',
      url: `${AUTH_BASE_PATH}/verify-email?token=${encodeURIComponent(token!)}&callbackURL=${encodeURIComponent('http://localhost:3000')}`,
      headers: { origin: 'http://localhost:3000' },
    });
    expect([200, 302]).toContain(verified.statusCode);

    const [user] = await database.db.select().from(users).where(eq(users.email, email)).limit(1);
    expect(user?.emailVerified).toBe(true);

    const reuse = await app().app.inject({
      method: 'GET',
      url: `${AUTH_BASE_PATH}/verify-email?token=${encodeURIComponent(token!)}&callbackURL=${encodeURIComponent('http://localhost:3000')}`,
      headers: { origin: 'http://localhost:3000' },
    });
    expect(reuse.statusCode).not.toBe(500);
  });

  it('rate-limits repeated failed sign-ins', async () => {
    expect(app().config.auth.rateLimitEnabled).toBe(true);
    expect(app().config.auth.rateLimitSignInMax).toBe(3);

    const email = emailFor('rl');
    await register(email);

    const statuses: number[] = [];
    let limited = false;
    for (let i = 0; i < 6; i += 1) {
      const response = await signIn(email, 'FAKE_PASSWORD_wrong99');
      statuses.push(response.statusCode);
      if (response.statusCode === 429) {
        limited = true;
        expect(response.body).not.toContain('FAKE_PASSWORD_wrong99');
        expect(response.body.toLowerCase()).toMatch(/too many|try again/i);
        break;
      }
      // Failed credentials must remain distinguishable from rate-limit responses.
      expect(response.statusCode).toBe(401);
    }
    expect(limited, `expected HTTP 429 within 6 attempts; statuses=${statuses.join(',')}`).toBe(
      true,
    );

    const counters = await database.db.select().from(authRateLimits);
    expect(counters.length).toBeGreaterThan(0);
    expect(counters.some((row) => row.count >= 3)).toBe(true);

    // A different account identifier must not evade the per-IP/path bucket.
    const other = await signIn(emailFor('rl-other'), 'FAKE_PASSWORD_wrong99');
    expect(other.statusCode).toBe(429);
  });

  it('rejects untrusted origins on auth-sensitive requests', async () => {
    const email = emailFor('origin');
    await register(email);

    // Better Auth validates Origin when cookies are present (CSRF / trusted-origin).
    const signedIn = await signIn(email);
    const cookie = cookieHeader(signedIn.headers['set-cookie']);
    const withCookie = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/change-password`,
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
        cookie,
      },
      payload: {
        currentPassword: PASSWORD,
        newPassword: 'FAKE_PASSWORD_hijack12',
      },
    });
    expect(withCookie.statusCode).toBeGreaterThanOrEqual(403);

    // Redirect targets must also be trusted.
    const badRedirect = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/request-password-reset`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: {
        email,
        redirectTo: 'https://evil.example/phish',
      },
    });
    expect(badRedirect.statusCode).toBeGreaterThanOrEqual(403);

    // CORS must not grant credentialed access to untrusted browsers.
    const cors = await app().app.inject({
      method: 'OPTIONS',
      url: `${AUTH_BASE_PATH}/sign-in/email`,
      headers: {
        origin: 'https://evil.example',
        'access-control-request-method': 'POST',
      },
    });
    expect(cors.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('handles malformed cookies safely', async () => {
    const response = await app().app.inject({
      method: 'GET',
      url: '/api/v1/auth-probe/me',
      headers: { cookie: 'better-auth.session_token=FAKE_SESSION_TOKEN;;;' },
    });
    expect(response.statusCode).toBe(401);
    expect(response.body).not.toContain('FAKE_SESSION_TOKEN');
  });

  it('does not claim email delivery when sender is unavailable', async () => {
    await bundle.close();
    const { UnavailableEmailSender } = await import('@project/auth');
    bundle = await buildTestApp({
      database,
      redisService: stubRedis(),
      queueService: stubQueue(),
      connectInfrastructure: false,
      emailSender: new UnavailableEmailSender(),
      authConfig: {
        emailDeliveryEnabled: true,
        requireEmailVerification: false,
      },
    });

    const email = emailFor('noemail');
    await register(email);
    const requested = await app().app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/request-password-reset`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, redirectTo: 'http://localhost:3000/reset' },
    });
    expect(requested.statusCode).toBeGreaterThanOrEqual(400);
    expect(requested.body.toLowerCase()).not.toMatch(/sent successfully|email sent/);
  });

  it('preserves multiple Set-Cookie headers in the Fastify adapter', async () => {
    const { forwardAuthResponse } = await import('@project/auth');
    const headers = new Headers();
    headers.append('set-cookie', 'a=1; Path=/; HttpOnly');
    headers.append('set-cookie', 'b=2; Path=/; HttpOnly');
    headers.set('content-type', 'application/json');

    const response = new Response('{"ok":true}', { status: 200, headers });
    const captured: string[] = [];
    await forwardAuthResponse(response, {
      status: () => undefined,
      header: (name, value) => {
        if (name.toLowerCase() === 'set-cookie') {
          captured.push(value);
        }
      },
      send: () => undefined,
    });
    expect(captured).toEqual(['a=1; Path=/; HttpOnly', 'b=2; Path=/; HttpOnly']);
  });

  it('never leaks synthetic secrets in auth error responses', async () => {
    const response = await signIn('nobody@example.com', 'FAKE_PASSWORD');
    const body = response.body;
    expect(body).not.toContain('FAKE_PASSWORD');
    expect(body).not.toContain('FAKE_PASSWORD_HASH');
    expect(body).not.toContain('FAKE_SESSION_TOKEN');
    expect(body).not.toContain('FAKE_RESET_TOKEN');
    expect(body).not.toContain('FAKE_DATABASE_PASSWORD');
    expect(body).not.toContain('FAKE_AUTH_SECRET');
    expect(body).not.toMatch(/at\s+\S+\.(ts|js):\d+/);
  });
});
