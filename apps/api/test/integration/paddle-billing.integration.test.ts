import { createHmac, randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import type { PaddleTransactionProvider } from '@project/billing';
import {
  ensureMigratedTestDatabase,
  paddleCheckoutAttempts,
  paddleWebhookEvents,
  truncateAllTables,
  type DatabaseHandle,
} from '@project/db';
import { eq } from 'drizzle-orm';

import {
  buildTestApp,
  stubQueue,
  stubRedis,
  type TestAppBundle,
} from '../helpers/build-test-app.js';

const PASSWORD = 'FAKE_PASSWORD_ok12';
const WEBHOOK_SECRET = 'pdl_ntfsec_integration_test';

function cookieHeader(setCookie: string | string[] | undefined): string {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return values.map((entry) => entry.split(';')[0]).join('; ');
}

function signBody(body: string, ts: number = Math.floor(Date.now() / 1000)): string {
  const h1 = createHmac('sha256', WEBHOOK_SECRET).update(`${ts}:${body}`).digest('hex');
  return `ts=${ts};h1=${h1}`;
}

function createFakeProvider(
  behavior: 'ok' | 'reject' | 'uncertain' = 'ok',
): PaddleTransactionProvider {
  let seq = 0;
  return {
    async createCheckoutTransaction(input) {
      if (behavior === 'reject') {
        return { kind: 'rejected', code: 'provider_rejected' };
      }
      if (behavior === 'uncertain') {
        return { kind: 'uncertain', code: 'provider_timeout' };
      }
      seq += 1;
      return {
        kind: 'created',
        transactionId: `txn_test_${seq}_${input.checkoutAttemptId.slice(0, 8)}`,
      };
    },
  };
}

describe('Paddle billing checkout (M59)', () => {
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
  }, 60_000);

  afterAll(async () => {
    if (bundle) {
      await bundle.close();
    }
    await database.close();
  });

  async function startApp(provider: PaddleTransactionProvider = createFakeProvider()) {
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
      paddleTransactionProvider: provider,
      config: {
        paddleBilling: {
          checkoutEnabled: true,
          unavailableReason: null,
          environment: 'sandbox',
          apiKey: 'test_api_key',
          webhookSecret: WEBHOOK_SECRET,
          clientToken: 'test_client_token',
          priceIds: { pro: 'pri_test_pro' },
        },
      },
    });
    return bundle;
  }

  async function authCookie(email: string): Promise<{ cookie: string; userId: string }> {
    const app = bundle!;
    const signup = await app.app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name: 'Billing User' },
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

  it('rejects unauthenticated checkout creation', async () => {
    await startApp();
    const response = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/checkout/transactions',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      payload: { planId: 'pro' },
    });
    expect(response.statusCode).toBe(401);
  });

  it('creates a server-controlled transaction for an allowed plan', async () => {
    await startApp();
    const { cookie, userId } = await authCookie(`bill.${unique}@example.com`);
    const response = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/checkout/transactions',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: { planId: 'pro' },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as {
      data: { checkoutAttemptId: string; transactionId: string; reused: boolean };
    };
    expect(body.data.transactionId).toMatch(/^txn_test_/);
    expect(body.data.reused).toBe(false);

    const [row] = await database.db
      .select()
      .from(paddleCheckoutAttempts)
      .where(eq(paddleCheckoutAttempts.id, body.data.checkoutAttemptId));
    expect(row?.userId).toBe(userId);
    expect(row?.status).toBe('provider_created');
    expect(row?.paddlePriceId).toBe('pri_test_pro');
  });

  it('rejects unknown plans and client-supplied price fields', async () => {
    await startApp();
    const { cookie } = await authCookie(`bill2.${unique}@example.com`);
    const unknown = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/checkout/transactions',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: { planId: 'enterprise' },
    });
    expect(unknown.statusCode).toBe(400);

    const withPrice = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/checkout/transactions',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: { planId: 'pro', priceId: 'pri_attacker' },
    });
    expect(withPrice.statusCode).toBe(400);
  });

  it('does not blindly retry after an uncertain provider outcome', async () => {
    await startApp(createFakeProvider('uncertain'));
    const { cookie } = await authCookie(`bill3.${unique}@example.com`);
    const first = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/checkout/transactions',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: { planId: 'pro' },
    });
    expect(first.statusCode).toBe(503);

    const rows = await database.db.select().from(paddleCheckoutAttempts);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe('provider_uncertain');
  });

  it('returns checkout config without secrets when enabled', async () => {
    await startApp();
    const { cookie } = await authCookie(`bill4.${unique}@example.com`);
    const response = await bundle!.app.inject({
      method: 'GET',
      url: '/api/v1/billing/checkout/config',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json() as {
      data: { available: boolean; clientToken: string | null; apiKey?: string };
    };
    expect(body.data.available).toBe(true);
    expect(body.data.clientToken).toBe('test_client_token');
    expect(body.data.apiKey).toBeUndefined();
  });

  it('disables checkout when Paddle is unconfigured', async () => {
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
      config: {
        paddleBilling: {
          checkoutEnabled: false,
          unavailableReason: 'Paddle checkout is not configured.',
          environment: 'sandbox',
          apiKey: null,
          webhookSecret: null,
          clientToken: null,
          priceIds: {},
        },
      },
    });
    const { cookie } = await authCookie(`bill5.${unique}@example.com`);
    const configResponse = await bundle.app.inject({
      method: 'GET',
      url: '/api/v1/billing/checkout/config',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(configResponse.statusCode).toBe(200);
    expect((configResponse.json() as { data: { available: boolean } }).data.available).toBe(false);

    const create = await bundle.app.inject({
      method: 'POST',
      url: '/api/v1/billing/checkout/transactions',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: { planId: 'pro' },
    });
    expect(create.statusCode).toBe(503);
  });

  it('verifies webhook signatures and processes transaction.completed idempotently', async () => {
    await startApp();
    const { cookie, userId } = await authCookie(`bill6.${unique}@example.com`);
    const created = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/checkout/transactions',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: { planId: 'pro' },
    });
    const txn = (
      created.json() as { data: { transactionId: string; checkoutAttemptId: string } }
    ).data;

    const eventId = `evt_${randomUUID()}`;
    const rawBody = JSON.stringify({
      event_id: eventId,
      event_type: 'transaction.completed',
      occurred_at: new Date().toISOString(),
      notification_id: `ntf_${randomUUID()}`,
      data: {
        id: txn.transactionId,
        status: 'completed',
        custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
      },
    });

    const bad = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/webhooks/paddle',
      headers: {
        'content-type': 'application/json',
        'paddle-signature': 'ts=1;h1=deadbeef',
      },
      payload: rawBody,
    });
    expect(bad.statusCode).toBe(403);

    const missing = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/webhooks/paddle',
      headers: { 'content-type': 'application/json' },
      payload: rawBody,
    });
    expect(missing.statusCode).toBe(400);

    const ok = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/webhooks/paddle',
      headers: {
        'content-type': 'application/json',
        'paddle-signature': signBody(rawBody),
      },
      payload: rawBody,
    });
    expect(ok.statusCode).toBe(200);

    const [attempt] = await database.db
      .select()
      .from(paddleCheckoutAttempts)
      .where(eq(paddleCheckoutAttempts.id, txn.checkoutAttemptId));
    expect(attempt?.status).toBe('completed');
    expect(attempt?.userId).toBe(userId);

    const dup = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/webhooks/paddle',
      headers: {
        'content-type': 'application/json',
        'paddle-signature': signBody(rawBody),
      },
      payload: rawBody,
    });
    expect(dup.statusCode).toBe(200);
    expect((dup.json() as { data: { duplicate: boolean } }).data.duplicate).toBe(true);

    const events = await database.db
      .select()
      .from(paddleWebhookEvents)
      .where(eq(paddleWebhookEvents.paddleEventId, eventId));
    expect(events).toHaveLength(1);
  });

  it('prevents cross-account attempt lookup', async () => {
    await startApp();
    const owner = await authCookie(`owner.${unique}@example.com`);
    const other = await authCookie(`other.${unique}@example.com`);
    const created = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/checkout/transactions',
      headers: {
        'content-type': 'application/json',
        cookie: owner.cookie,
        origin: 'http://localhost:3000',
      },
      payload: { planId: 'pro' },
    });
    const attemptId = (created.json() as { data: { checkoutAttemptId: string } }).data
      .checkoutAttemptId;

    const peek = await bundle!.app.inject({
      method: 'GET',
      url: `/api/v1/billing/checkout/attempts/${attemptId}`,
      headers: { cookie: other.cookie, origin: 'http://localhost:3000' },
    });
    expect(peek.statusCode).toBe(404);
  });

  it('ignores unsupported signed event types without changing attempt status', async () => {
    await startApp();
    const { cookie } = await authCookie(`bill7.${unique}@example.com`);
    const created = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/checkout/transactions',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'http://localhost:3000',
      },
      payload: { planId: 'pro' },
    });
    const txn = (created.json() as { data: { transactionId: string; checkoutAttemptId: string } })
      .data;

    const rawBody = JSON.stringify({
      event_id: `evt_${randomUUID()}`,
      event_type: 'transaction.paid',
      data: { id: txn.transactionId },
    });
    const response = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/webhooks/paddle',
      headers: {
        'content-type': 'application/json',
        'paddle-signature': signBody(rawBody),
      },
      payload: rawBody,
    });
    expect(response.statusCode).toBe(200);

    const [attempt] = await database.db
      .select()
      .from(paddleCheckoutAttempts)
      .where(eq(paddleCheckoutAttempts.id, txn.checkoutAttemptId));
    expect(attempt?.status).toBe('provider_created');
  });
});
