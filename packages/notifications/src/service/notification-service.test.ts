import { describe, expect, it } from 'vitest';

import type { EmailConfig } from '@project/config';

import { NotificationError } from '../errors/notification-error.js';
import { MemoryEmailTransport } from '../transport/memory-email-transport.js';
import { UnavailableEmailTransport } from '../transport/unavailable-email-transport.js';
import { MemoryDeliveryStore } from '../testing/memory-delivery-store.js';
import { createNotificationService } from './notification-service.js';

function testEmailConfig(overrides?: Partial<EmailConfig>): EmailConfig {
  return {
    transport: 'memory',
    fromAddress: 'noreply@localhost',
    smtp: {
      host: null,
      port: 587,
      secure: false,
      user: null,
      password: null,
      url: null,
    },
    allowedLinkOrigins: ['http://localhost:3001'],
    maxAttempts: 3,
    retryBackoffMs: 10,
    ...overrides,
  };
}

describe('NotificationService (M47)', () => {
  it('rejects unknown notification types at the catalog boundary', async () => {
    const service = createNotificationService({
      store: new MemoryDeliveryStore(),
      transport: new MemoryEmailTransport(),
      config: testEmailConfig(),
    });

    await expect(
      service.dispatch({
        // @ts-expect-error intentional invalid type
        type: 'newsletter',
        recipientEmail: 'user@example.com',
        variables: { actionUrl: 'http://localhost:3001/x' },
      }),
    ).rejects.toBeInstanceOf(NotificationError);
  });

  it('marks provider_accepted without claiming mailbox delivery', async () => {
    const transport = new MemoryEmailTransport();
    const store = new MemoryDeliveryStore();
    const service = createNotificationService({
      store,
      transport,
      config: testEmailConfig(),
    });

    const result = await service.dispatch({
      type: 'email_verification',
      recipientEmail: 'user@example.com',
      variables: { actionUrl: 'http://localhost:3001/verify?token=t1' },
      idempotencyKey: 'verify:user:t1',
    });

    expect(result.status).toBe('provider_accepted');
    expect(transport.messages).toHaveLength(1);
    expect(transport.messages[0]?.subject).toMatch(/Verify/i);
    if (result.status === 'provider_accepted') {
      const record = await store.getById(result.deliveryId);
      expect(record?.status).toBe('provider_accepted');
    }
  });

  it('is idempotent for the same idempotency key after acceptance', async () => {
    const transport = new MemoryEmailTransport();
    const service = createNotificationService({
      store: new MemoryDeliveryStore(),
      transport,
      config: testEmailConfig(),
    });

    const first = await service.dispatch({
      type: 'password_reset',
      recipientEmail: 'user@example.com',
      variables: { actionUrl: 'http://localhost:3001/reset?token=t2' },
      idempotencyKey: 'reset:user:t2',
    });
    const second = await service.dispatch({
      type: 'password_reset',
      recipientEmail: 'user@example.com',
      variables: { actionUrl: 'http://localhost:3001/reset?token=t2' },
      idempotencyKey: 'reset:user:t2',
    });

    expect(first.status).toBe('provider_accepted');
    expect(second.status).toBe('provider_accepted');
    expect(second.duplicate).toBe(true);
    expect(transport.messages).toHaveLength(1);
  });

  it('fails controlled when transport is unavailable', async () => {
    const service = createNotificationService({
      store: new MemoryDeliveryStore(),
      transport: new UnavailableEmailTransport(),
      config: testEmailConfig({
        transport: 'unavailable',
        fromAddress: 'noreply@localhost',
      }),
    });

    await expect(
      service.dispatch({
        type: 'password_reset',
        recipientEmail: 'user@example.com',
        variables: { actionUrl: 'http://localhost:3001/reset?token=t3' },
      }),
    ).rejects.toMatchObject({ code: 'TRANSPORT_UNAVAILABLE' });
  });

  it('queues retry on transient failure without duplicating acceptance', async () => {
    const queued: string[] = [];
    let calls = 0;
    let nowMs = Date.UTC(2026, 0, 1, 0, 0, 0);
    const flaky = {
      name: 'flaky',
      async send() {
        calls += 1;
        if (calls === 1) {
          throw new NotificationError('PROVIDER_TRANSIENT', 'temporary', { retryable: true });
        }
        return {
          outcome: 'provider_accepted' as const,
          provider: 'flaky',
          providerMessageId: 'msg-2',
        };
      },
    };

    const store = new MemoryDeliveryStore();
    const service = createNotificationService({
      store,
      transport: flaky,
      config: testEmailConfig({ maxAttempts: 3, retryBackoffMs: 1_000 }),
      now: () => new Date(nowMs),
      enqueueDelivery: async (deliveryId) => {
        queued.push(deliveryId);
      },
    });

    const first = await service.dispatch({
      type: 'email_verification',
      recipientEmail: 'user@example.com',
      variables: { actionUrl: 'http://localhost:3001/verify?token=t4' },
      idempotencyKey: 'verify:t4',
    });
    expect(first.status).toBe('queued');
    expect(queued).toHaveLength(1);

    nowMs += 2_000;
    const retried = await service.processDeliveryById(queued[0]!);
    expect(retried.status).toBe('provider_accepted');
  });
});

