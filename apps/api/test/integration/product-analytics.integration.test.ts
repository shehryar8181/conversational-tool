import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import {
  bootstrapInitialAdmin,
  ensureMigratedTestDatabase,
  productAnalyticsEvents,
  truncateAllTables,
  users,
  type DatabaseHandle,
} from '@project/db';
import { PRODUCT_ANALYTICS_SCHEMA_VERSION } from '@project/validation';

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

describe('Product analytics (M52)', () => {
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

  function featureEvent(eventId = randomUUID()) {
    return {
      eventId,
      name: 'feature_used' as const,
      schemaVersion: PRODUCT_ANALYTICS_SCHEMA_VERSION,
      surface: 'desktop' as const,
      properties: { feature: 'meeting_assistance' as const },
    };
  }

  it('defaults consent to disabled and discards ingest without consent', async () => {
    const cookie = await registerAndSignIn(emailFor('customer'));
    const consent = await app().app.inject({
      method: 'GET',
      url: '/api/v1/me/privacy/analytics',
      headers: { cookie },
    });
    expect(consent.statusCode).toBe(200);
    expect(consent.json().data.enabled).toBe(false);

    const ingest = await app().app.inject({
      method: 'POST',
      url: '/api/v1/me/product-analytics/events',
      headers: { cookie },
      payload: { events: [featureEvent()] },
    });
    expect(ingest.statusCode).toBe(200);
    expect(ingest.json().data).toMatchObject({ accepted: 0, discarded: 1 });

    const rows = await database.db.select().from(productAnalyticsEvents);
    expect(rows).toHaveLength(0);
  });

  it('accepts allowlisted events when consented and is idempotent', async () => {
    const cookie = await registerAndSignIn(emailFor('opted-in'));
    const enable = await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me/privacy/analytics',
      headers: { cookie },
      payload: { enabled: true },
    });
    expect(enable.statusCode).toBe(200);
    expect(enable.json().data.enabled).toBe(true);

    const eventId = randomUUID();
    const first = await app().app.inject({
      method: 'POST',
      url: '/api/v1/me/product-analytics/events',
      headers: { cookie },
      payload: { events: [featureEvent(eventId)] },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().data.accepted).toBe(1);

    const retry = await app().app.inject({
      method: 'POST',
      url: '/api/v1/me/product-analytics/events',
      headers: { cookie },
      payload: { events: [featureEvent(eventId)] },
    });
    expect(retry.statusCode).toBe(200);
    expect(retry.json().data).toMatchObject({ accepted: 0, duplicates: 1 });

    const featureRows = await database.db
      .select()
      .from(productAnalyticsEvents)
      .where(eq(productAnalyticsEvents.eventName, 'feature_used'));
    expect(featureRows).toHaveLength(1);
  });

  it('rejects unauthenticated ingest and unknown event properties', async () => {
    const anonymous = await app().app.inject({
      method: 'POST',
      url: '/api/v1/me/product-analytics/events',
      payload: { events: [featureEvent()] },
    });
    expect(anonymous.statusCode).toBe(401);

    const cookie = await registerAndSignIn(emailFor('invalid'));
    await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me/privacy/analytics',
      headers: { cookie },
      payload: { enabled: true },
    });

    const bad = await app().app.inject({
      method: 'POST',
      url: '/api/v1/me/product-analytics/events',
      headers: { cookie },
      payload: {
        events: [
          {
            ...featureEvent(),
            properties: { feature: 'meeting_assistance', email: 'x@y.com' },
          },
        ],
      },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('rejects non-admin aggregate access and returns aggregates without user ids', async () => {
    const customerCookie = await registerAndSignIn(emailFor('viewer'));
    const forbidden = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/product-analytics/summary?preset=7d',
      headers: { cookie: customerCookie },
    });
    expect(forbidden.statusCode).toBe(403);

    const adminCookie = await bootstrapSuperAdmin(emailFor('admin'));
    await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me/privacy/analytics',
      headers: { cookie: adminCookie },
      payload: { enabled: true },
    });
    await app().app.inject({
      method: 'POST',
      url: '/api/v1/me/product-analytics/events',
      headers: { cookie: adminCookie },
      payload: { events: [featureEvent()] },
    });

    const summary = await app().app.inject({
      method: 'GET',
      url: '/api/v1/admin/product-analytics/summary?preset=7d',
      headers: { cookie: adminCookie },
    });
    expect(summary.statusCode).toBe(200);
    const body = summary.json().data;
    expect(body.summary.eventCount).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(body)).not.toMatch(/@example\.com/);
    expect(body.summary).not.toHaveProperty('events');
    expect(body.summary).not.toHaveProperty('userIds');
  });

  it('records desktop_app_connected on new device registration when consented', async () => {
    const cookie = await registerAndSignIn(emailFor('device'));
    await app().app.inject({
      method: 'PATCH',
      url: '/api/v1/me/privacy/analytics',
      headers: { cookie },
      payload: { enabled: true },
    });

    const deviceId = randomUUID();
    const register = await app().app.inject({
      method: 'POST',
      url: '/api/v1/devices',
      headers: { cookie },
      payload: {
        clientInstanceId: deviceId,
        name: 'Test Desktop',
        platform: 'WINDOWS',
        appVersion: '0.0.0',
      },
    });
    expect(register.statusCode).toBe(200);

    // Allow fire-and-forget analytics write.
    await new Promise((resolve) => setTimeout(resolve, 50));

    const connected = await database.db
      .select()
      .from(productAnalyticsEvents)
      .where(eq(productAnalyticsEvents.eventName, 'desktop_app_connected'));
    expect(connected.length).toBeGreaterThanOrEqual(1);
  });
});
