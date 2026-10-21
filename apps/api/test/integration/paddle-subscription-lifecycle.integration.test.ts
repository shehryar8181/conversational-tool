import { createHmac, randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import { AUTH_BASE_PATH, FakeEmailSender } from '@project/auth';
import type { PaddleTransactionProvider } from '@project/billing';
import {
  EntitlementAssignmentsRepository,
  ensureMigratedTestDatabase,
  paddleCheckoutAttempts,
  paddleSubscriptions,
  paddleWebhookEvents,
  truncateAllTables,
  type DatabaseHandle,
} from '@project/db';

import {
  buildTestApp,
  stubQueue,
  stubRedis,
  type TestAppBundle,
} from '../helpers/build-test-app.js';

const PASSWORD = 'FAKE_PASSWORD_ok12';
const WEBHOOK_SECRET = 'pdl_ntfsec_subscription_test';
const PRICE_ID = 'pri_test_pro';

function cookieHeader(setCookie: string | string[] | undefined): string {
  const values = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return values.map((entry) => entry.split(';')[0]).join('; ');
}

function signBody(body: string, ts: number = Math.floor(Date.now() / 1000)): string {
  const h1 = createHmac('sha256', WEBHOOK_SECRET).update(`${ts}:${body}`).digest('hex');
  return `ts=${ts};h1=${h1}`;
}

function createFakeProvider(): PaddleTransactionProvider {
  let seq = 0;
  return {
    async createCheckoutTransaction(input) {
      seq += 1;
      return {
        kind: 'created',
        transactionId: `txn_life_${seq}_${input.checkoutAttemptId.slice(0, 8)}`,
      };
    },
  };
}

describe('Paddle subscription lifecycle (M60)', () => {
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
      paddleTransactionProvider: createFakeProvider(),
      createPaddlePortalSession: async () => ({
        overviewUrl: 'https://sandbox-portal.paddle.test/overview',
      }),
      config: {
        paddleBilling: {
          checkoutEnabled: true,
          unavailableReason: null,
          environment: 'sandbox',
          apiKey: 'test_api_key',
          webhookSecret: WEBHOOK_SECRET,
          clientToken: 'test_client_token',
          priceIds: { pro: PRICE_ID },
        },
      },
    });
  }, 60_000);

  afterAll(async () => {
    if (bundle) {
      await bundle.close();
    }
    await database.close();
  });

  async function authCookie(email: string): Promise<{ cookie: string; userId: string }> {
    const signup = await bundle!.app.inject({
      method: 'POST',
      url: `${AUTH_BASE_PATH}/sign-up/email`,
      headers: {
        'content-type': 'application/json',
        origin: 'http://localhost:3000',
      },
      payload: { email, password: PASSWORD, name: 'Lifecycle User' },
    });
    expect(signup.statusCode).toBe(200);
    const body = signup.json() as { user?: { id?: string } };
    return {
      cookie: cookieHeader(signup.headers['set-cookie']),
      userId: body.user!.id as string,
    };
  }

  async function createCheckout(cookie: string) {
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
    expect(created.statusCode).toBe(200);
    return (created.json() as { data: { transactionId: string; checkoutAttemptId: string } })
      .data;
  }

  async function postWebhook(rawBody: string) {
    return bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/webhooks/paddle',
      headers: {
        'content-type': 'application/json',
        'paddle-signature': signBody(rawBody),
      },
      payload: rawBody,
    });
  }

  it('links transaction.completed to a subscription and assigns pro entitlements', async () => {
    const { cookie, userId } = await authCookie(`life.${unique}@example.com`);
    const txn = await createCheckout(cookie);
    const subId = `sub_${randomUUID()}`;
    const customerId = `ctm_${randomUUID()}`;

    const rawBody = JSON.stringify({
      event_id: `evt_${randomUUID()}`,
      event_type: 'transaction.completed',
      occurred_at: new Date().toISOString(),
      data: {
        id: txn.transactionId,
        status: 'completed',
        customer_id: customerId,
        subscription_id: subId,
        items: [{ price_id: PRICE_ID, quantity: 1 }],
        custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
      },
    });

    const response = await postWebhook(rawBody);
    expect(response.statusCode).toBe(200);

    const [attempt] = await database.db
      .select()
      .from(paddleCheckoutAttempts)
      .where(eq(paddleCheckoutAttempts.id, txn.checkoutAttemptId));
    expect(attempt?.status).toBe('completed');

    const [sub] = await database.db
      .select()
      .from(paddleSubscriptions)
      .where(eq(paddleSubscriptions.paddleSubscriptionId, subId));
    expect(sub?.userId).toBe(userId);
    expect(sub?.status).toBe('active');
    expect(sub?.planId).toBe('pro');

    const assignment = await new EntitlementAssignmentsRepository(database.db).findEffectiveForUser(
      userId,
    );
    expect(assignment?.policyKey).toBe('pro');
    expect(assignment?.source).toBe('paddle');

    const state = await bundle!.app.inject({
      method: 'GET',
      url: '/api/v1/billing/subscription',
      headers: { cookie, origin: 'http://localhost:3000' },
    });
    expect(state.statusCode).toBe(200);
    const body = state.json() as {
      data: { effectivePlanId: string | null; entitlementPolicyKey: string };
    };
    expect(body.data.effectivePlanId).toBe('pro');
    expect(body.data.entitlementPolicyKey).toBe('pro');
  });

  it('revokes paddle-sourced pro access on subscription.canceled', async () => {
    const { cookie, userId } = await authCookie(`cancel.${unique}@example.com`);
    const txn = await createCheckout(cookie);
    const subId = `sub_${randomUUID()}`;
    const customerId = `ctm_${randomUUID()}`;
    const t0 = Date.now();

    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'transaction.completed',
        occurred_at: new Date(t0).toISOString(),
        data: {
          id: txn.transactionId,
          customer_id: customerId,
          subscription_id: subId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
          custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
        },
      }),
    );

    const canceled = await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'subscription.canceled',
        occurred_at: new Date(t0 + 1000).toISOString(),
        data: {
          id: subId,
          status: 'canceled',
          customer_id: customerId,
          canceled_at: new Date(t0 + 1000).toISOString(),
          items: [{ price_id: PRICE_ID, quantity: 1 }],
        },
      }),
    );
    expect(canceled.statusCode).toBe(200);

    const assignment = await new EntitlementAssignmentsRepository(database.db).findEffectiveForUser(
      userId,
    );
    expect(assignment?.policyKey).toBe('default');
    expect(assignment?.source).toBe('system');
  });

  it('keeps access while cancellation is only scheduled and status remains active', async () => {
    const { cookie, userId } = await authCookie(`sched.${unique}@example.com`);
    const txn = await createCheckout(cookie);
    const subId = `sub_${randomUUID()}`;
    const customerId = `ctm_${randomUUID()}`;
    const t0 = Date.now();

    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'transaction.completed',
        occurred_at: new Date(t0).toISOString(),
        data: {
          id: txn.transactionId,
          customer_id: customerId,
          subscription_id: subId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
          custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
        },
      }),
    );

    const updated = await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'subscription.updated',
        occurred_at: new Date(t0 + 2000).toISOString(),
        data: {
          id: subId,
          status: 'active',
          customer_id: customerId,
          next_billed_at: new Date(t0 + 30 * 86400000).toISOString(),
          scheduled_change: {
            action: 'cancel',
            effective_at: new Date(t0 + 30 * 86400000).toISOString(),
          },
          items: [{ price_id: PRICE_ID, quantity: 1 }],
        },
      }),
    );
    expect(updated.statusCode).toBe(200);

    const [sub] = await database.db
      .select()
      .from(paddleSubscriptions)
      .where(eq(paddleSubscriptions.paddleSubscriptionId, subId));
    expect(sub?.status).toBe('active');
    expect(sub?.scheduledChangeAction).toBe('cancel');

    const assignment = await new EntitlementAssignmentsRepository(database.db).findEffectiveForUser(
      userId,
    );
    expect(assignment?.policyKey).toBe('pro');
  });

  it('ignores stale out-of-order events that would regress status', async () => {
    const { cookie } = await authCookie(`order.${unique}@example.com`);
    const txn = await createCheckout(cookie);
    const subId = `sub_${randomUUID()}`;
    const customerId = `ctm_${randomUUID()}`;
    const t0 = Date.now();

    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'transaction.completed',
        occurred_at: new Date(t0).toISOString(),
        data: {
          id: txn.transactionId,
          customer_id: customerId,
          subscription_id: subId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
          custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
        },
      }),
    );

    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'subscription.canceled',
        occurred_at: new Date(t0 + 5000).toISOString(),
        data: {
          id: subId,
          status: 'canceled',
          customer_id: customerId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
        },
      }),
    );

    // Stale activated event older than cancel — must not resurrect access.
    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'subscription.activated',
        occurred_at: new Date(t0 + 1000).toISOString(),
        data: {
          id: subId,
          status: 'active',
          customer_id: customerId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
        },
      }),
    );

    const [sub] = await database.db
      .select()
      .from(paddleSubscriptions)
      .where(eq(paddleSubscriptions.paddleSubscriptionId, subId));
    expect(sub?.status).toBe('canceled');
  });

  it('deduplicates subscription webhook deliveries', async () => {
    const { cookie } = await authCookie(`dup.${unique}@example.com`);
    const txn = await createCheckout(cookie);
    const subId = `sub_${randomUUID()}`;
    const customerId = `ctm_${randomUUID()}`;
    const eventId = `evt_${randomUUID()}`;

    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'transaction.completed',
        occurred_at: new Date().toISOString(),
        data: {
          id: txn.transactionId,
          customer_id: customerId,
          subscription_id: subId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
          custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
        },
      }),
    );

    const body = JSON.stringify({
      event_id: eventId,
      event_type: 'subscription.updated',
      occurred_at: new Date().toISOString(),
      data: {
        id: subId,
        status: 'past_due',
        customer_id: customerId,
        items: [{ price_id: PRICE_ID, quantity: 1 }],
      },
    });
    const first = await postWebhook(body);
    const second = await postWebhook(body);
    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect((second.json() as { data: { duplicate: boolean } }).data.duplicate).toBe(true);

    const events = await database.db
      .select()
      .from(paddleWebhookEvents)
      .where(eq(paddleWebhookEvents.paddleEventId, eventId));
    expect(events).toHaveLength(1);
  });

  it('preserves admin entitlement assignments when paddle cancels', async () => {
    const { cookie, userId } = await authCookie(`admingrant.${unique}@example.com`);
    const txn = await createCheckout(cookie);
    const subId = `sub_${randomUUID()}`;
    const customerId = `ctm_${randomUUID()}`;

    await new EntitlementAssignmentsRepository(database.db).upsertAssignment({
      userId,
      policyKey: 'pro',
      source: 'admin',
    });

    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'transaction.completed',
        occurred_at: new Date().toISOString(),
        data: {
          id: txn.transactionId,
          customer_id: customerId,
          subscription_id: subId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
          custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
        },
      }),
    );

    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'subscription.canceled',
        occurred_at: new Date(Date.now() + 1000).toISOString(),
        data: {
          id: subId,
          status: 'canceled',
          customer_id: customerId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
        },
      }),
    );

    const assignment = await new EntitlementAssignmentsRepository(database.db).findEffectiveForUser(
      userId,
    );
    expect(assignment?.policyKey).toBe('pro');
    expect(assignment?.source).toBe('admin');
  });

  it('creates a portal session only for the authenticated account', async () => {
    const owner = await authCookie(`portal.owner.${unique}@example.com`);
    const other = await authCookie(`portal.other.${unique}@example.com`);
    const txn = await createCheckout(owner.cookie);
    const subId = `sub_${randomUUID()}`;

    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'transaction.completed',
        occurred_at: new Date().toISOString(),
        data: {
          id: txn.transactionId,
          customer_id: `ctm_${randomUUID()}`,
          subscription_id: subId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
          custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
        },
      }),
    );

    const ok = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/portal-session',
      headers: {
        'content-type': 'application/json',
        cookie: owner.cookie,
        origin: 'http://localhost:3000',
      },
      payload: {},
    });
    expect(ok.statusCode).toBe(200);
    expect((ok.json() as { data: { portalUrl: string } }).data.portalUrl).toContain('https://');

    const denied = await bundle!.app.inject({
      method: 'POST',
      url: '/api/v1/billing/portal-session',
      headers: {
        'content-type': 'application/json',
        cookie: other.cookie,
        origin: 'http://localhost:3000',
      },
      payload: {},
    });
    expect(denied.statusCode).toBe(404);
  });

  it('returns pending for unmatched subscription events so Paddle can retry', async () => {
    const response = await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'subscription.activated',
        occurred_at: new Date().toISOString(),
        data: {
          id: `sub_orphan_${randomUUID()}`,
          status: 'active',
          customer_id: `ctm_orphan_${randomUUID()}`,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
        },
      }),
    );
    expect(response.statusCode).toBe(503);
  });

  it('serializes concurrent duplicate webhook deliveries for the same event id', async () => {
    const { cookie, userId } = await authCookie(`storm.${unique}@example.com`);
    const txn = await createCheckout(cookie);
    const subId = `sub_${randomUUID()}`;
    const customerId = `ctm_${randomUUID()}`;
    const eventId = `evt_storm_${randomUUID()}`;
    const body = JSON.stringify({
      event_id: eventId,
      event_type: 'transaction.completed',
      occurred_at: new Date().toISOString(),
      data: {
        id: txn.transactionId,
        customer_id: customerId,
        subscription_id: subId,
        items: [{ price_id: PRICE_ID, quantity: 1 }],
        custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
      },
    });
    const signature = signBody(body);

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        bundle!.app.inject({
          method: 'POST',
          url: '/api/v1/billing/webhooks/paddle',
          headers: {
            'content-type': 'application/json',
            'paddle-signature': signature,
          },
          payload: body,
        }),
      ),
    );

    expect(results.every((response) => response.statusCode === 200)).toBe(true);
    const duplicates = results.filter(
      (response) => (response.json() as { data: { duplicate?: boolean } }).data?.duplicate === true,
    );
    expect(duplicates.length).toBeGreaterThanOrEqual(1);

    const events = await database.db
      .select()
      .from(paddleWebhookEvents)
      .where(eq(paddleWebhookEvents.paddleEventId, eventId));
    expect(events).toHaveLength(1);
    expect(events[0]?.processingStatus).toBe('processed');

    const subs = await database.db
      .select()
      .from(paddleSubscriptions)
      .where(eq(paddleSubscriptions.paddleSubscriptionId, subId));
    expect(subs).toHaveLength(1);
    expect(subs[0]?.userId).toBe(userId);

    const assignment = await new EntitlementAssignmentsRepository(database.db).findEffectiveForUser(
      userId,
    );
    expect(assignment?.policyKey).toBe('pro');
  });

  it('prevents cross-account billing subscription visibility', async () => {
    const owner = await authCookie(`sub.owner.${unique}@example.com`);
    const other = await authCookie(`sub.other.${unique}@example.com`);
    const txn = await createCheckout(owner.cookie);
    const subId = `sub_${randomUUID()}`;

    await postWebhook(
      JSON.stringify({
        event_id: `evt_${randomUUID()}`,
        event_type: 'transaction.completed',
        occurred_at: new Date().toISOString(),
        data: {
          id: txn.transactionId,
          customer_id: `ctm_${randomUUID()}`,
          subscription_id: subId,
          items: [{ price_id: PRICE_ID, quantity: 1 }],
          custom_data: { checkoutAttemptId: txn.checkoutAttemptId },
        },
      }),
    );

    const ownerView = await bundle!.app.inject({
      method: 'GET',
      url: '/api/v1/billing/subscription',
      headers: { cookie: owner.cookie, origin: 'http://localhost:3000' },
    });
    expect(ownerView.statusCode).toBe(200);
    expect(
      (ownerView.json() as { data: { effectivePlanId: string | null } }).data.effectivePlanId,
    ).toBe('pro');

    const otherView = await bundle!.app.inject({
      method: 'GET',
      url: '/api/v1/billing/subscription',
      headers: { cookie: other.cookie, origin: 'http://localhost:3000' },
    });
    expect(otherView.statusCode).toBe(200);
    expect(
      (otherView.json() as { data: { effectivePlanId: string | null } }).data.effectivePlanId,
    ).toBeNull();
  });
});
