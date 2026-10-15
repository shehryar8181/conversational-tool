import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { verifyPaddleWebhookEvent } from './paddle-webhook.js';

const SECRET = 'pdl_ntfsec_test_secret';

function signBody(body: string, ts: number = Math.floor(Date.now() / 1000)): string {
  const h1 = createHmac('sha256', SECRET).update(`${ts}:${body}`).digest('hex');
  return `ts=${ts};h1=${h1}`;
}

describe('verifyPaddleWebhookEvent', () => {
  it('accepts a correctly signed transaction.completed event', async () => {
    const body = JSON.stringify({
      event_id: 'evt_01test',
      event_type: 'transaction.completed',
      occurred_at: new Date().toISOString(),
      notification_id: 'ntf_01test',
      data: {
        id: 'txn_01test',
        status: 'completed',
        customer_id: 'ctm_01test',
        subscription_id: 'sub_01test',
        custom_data: { checkoutAttemptId: '11111111-1111-4111-8111-111111111111' },
      },
    });
    const verified = await verifyPaddleWebhookEvent({
      rawBody: body,
      signatureHeader: signBody(body),
      webhookSecret: SECRET,
    });
    expect(verified.eventId).toBe('evt_01test');
    expect(verified.eventType).toBe('transaction.completed');
    expect(verified.paddleTransactionId).toBe('txn_01test');
    expect(verified.paddleSubscriptionId).toBe('sub_01test');
    expect(verified.paddleCustomerId).toBe('ctm_01test');
    expect(verified.checkoutAttemptId).toBe('11111111-1111-4111-8111-111111111111');
    expect(verified.supported).toBe(true);
  });

  it('accepts a correctly signed subscription.activated event', async () => {
    const body = JSON.stringify({
      event_id: 'evt_sub_activated',
      event_type: 'subscription.activated',
      occurred_at: new Date().toISOString(),
      data: {
        id: 'sub_01active',
        status: 'active',
        customer_id: 'ctm_01test',
        next_billed_at: '2026-11-15T00:00:00.000Z',
        items: [{ price_id: 'pri_01sandbox', quantity: 1 }],
      },
    });
    const verified = await verifyPaddleWebhookEvent({
      rawBody: body,
      signatureHeader: signBody(body),
      webhookSecret: SECRET,
    });
    expect(verified.paddleSubscriptionId).toBe('sub_01active');
    expect(verified.subscriptionStatus).toBe('active');
    expect(verified.paddlePriceId).toBe('pri_01sandbox');
    expect(verified.supported).toBe(true);
  });

  it('rejects an invalid signature', async () => {
    const body = JSON.stringify({
      event_id: 'evt_bad',
      event_type: 'transaction.completed',
      data: { id: 'txn_01' },
    });
    await expect(
      verifyPaddleWebhookEvent({
        rawBody: body,
        signatureHeader: 'ts=1;h1=deadbeef',
        webhookSecret: SECRET,
      }),
    ).rejects.toThrow(/signature/i);
  });

  it('rejects a stale timestamp beyond the SDK five-second tolerance', async () => {
    const body = JSON.stringify({
      event_id: 'evt_stale',
      event_type: 'transaction.completed',
      data: { id: 'txn_01' },
    });
    const staleTs = Math.floor(Date.now() / 1000) - 30;
    await expect(
      verifyPaddleWebhookEvent({
        rawBody: body,
        signatureHeader: signBody(body, staleTs),
        webhookSecret: SECRET,
      }),
    ).rejects.toThrow(/signature/i);
  });

  it('rejects when the body is altered after signing', async () => {
    const body = JSON.stringify({
      event_id: 'evt_tamper',
      event_type: 'transaction.completed',
      data: { id: 'txn_01' },
    });
    const signature = signBody(body);
    const tampered = body.replace('txn_01', 'txn_hijacked');
    await expect(
      verifyPaddleWebhookEvent({
        rawBody: tampered,
        signatureHeader: signature,
        webhookSecret: SECRET,
      }),
    ).rejects.toThrow(/signature/i);
  });
});
