import { UnavailableEmailSender, type AuthEmailSender } from '@project/auth';
import { loadEmailConfig, type EmailConfig } from '@project/config';
import { NotificationDeliveriesRepository, type DatabaseHandle } from '@project/db';
import {
  createEmailTransport,
  createNotificationService,
  type EmailTransport,
  type NotificationDeliveryStore,
  type NotificationService,
} from '@project/notifications';

import type { ApiQueueService } from '../services/queue-service.js';
import { NotificationAuthEmailSender } from './notification-auth-email-sender.js';

export interface NotificationRuntime {
  readonly config: EmailConfig;
  readonly transport: EmailTransport;
  readonly service: NotificationService;
  readonly emailSender: AuthEmailSender;
}

/**
 * Wire M47 notification delivery for the API process.
 * Tests may inject FakeEmailSender and skip this helper.
 */
export function createNotificationRuntime(input: {
  readonly database: DatabaseHandle;
  readonly queueService: ApiQueueService;
  readonly environment: 'development' | 'test' | 'production';
  readonly emailDeliveryEnabled: boolean;
}): NotificationRuntime {
  const config = loadEmailConfig({ environment: input.environment });
  const transport = createEmailTransport(config);
  const store = new NotificationDeliveriesRepository(
    input.database.db,
  ) as unknown as NotificationDeliveryStore;
  const service = createNotificationService({
    store,
    transport,
    config,
    enqueueDelivery: async (deliveryId) => {
      await input.queueService.enqueueNotificationEmailDeliver({ deliveryId });
    },
  });

  if (!input.emailDeliveryEnabled || config.transport === 'unavailable') {
    return {
      config,
      transport,
      service,
      emailSender: new UnavailableEmailSender(),
    };
  }

  return {
    config,
    transport,
    service,
    emailSender: new NotificationAuthEmailSender(service),
  };
}
