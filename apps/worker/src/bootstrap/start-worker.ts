import { loadEmailConfig } from '@project/config';
import {
  AiUsageEventsRepository,
  NotificationDeliveriesRepository,
  createDatabase,
} from '@project/db';
import {
  createEmailTransport,
  createNotificationService,
  type NotificationDeliveryStore,
} from '@project/notifications';
import {
  NOTIFICATION_EMAIL_DELIVER_JOB,
  USAGE_PERSIST_JOB,
  createWorkerRuntime,
  loadQueueRuntimeConfig,
  processNotificationEmailDeliver,
  processUsagePersist,
  type WorkerRuntime,
} from '@project/queue';
import { createConsoleLogger } from '@project/telemetry';

import { loadWorkerConfig } from '../config/worker-config.js';
import { describeWorkerReadiness } from '../health/readiness.js';

export interface StartedWorker {
  runtime: WorkerRuntime;
  stop: () => Promise<void>;
}

export async function startWorkerProcess(): Promise<StartedWorker> {
  const config = loadWorkerConfig();
  const logger = createConsoleLogger(config.serviceName);
  const runtimeConfig = loadQueueRuntimeConfig();
  const database = createDatabase();
  const usageRepo = new AiUsageEventsRepository(database.db);
  const emailConfig = loadEmailConfig({ environment: config.environment });
  const notificationService = createNotificationService({
    store: new NotificationDeliveriesRepository(
      database.db,
    ) as unknown as NotificationDeliveryStore,
    transport: createEmailTransport(emailConfig),
    config: emailConfig,
  });

  const runtime = createWorkerRuntime({
    runtime: runtimeConfig,
    logger,
    additionalProcessors: {
      [USAGE_PERSIST_JOB]: async (payload) =>
        processUsagePersist(payload, {
          insertIdempotent: (input) => usageRepo.insertIdempotent(input),
        }),
      [NOTIFICATION_EMAIL_DELIVER_JOB]: async (payload) =>
        processNotificationEmailDeliver(payload, {
          processDeliveryById: async (deliveryId) => {
            const result = await notificationService.processDeliveryById(deliveryId);
            return { status: result.status };
          },
        }),
    },
  });

  try {
    await runtime.start();
  } catch (error) {
    await database.close().catch(() => undefined);
    const message = error instanceof Error ? error.message : 'Worker failed to start';
    console.error('[worker] failed to start:', message);
    console.error('[worker] Try `pnpm infra:up` then `pnpm redis:health`.');
    throw error;
  }

  console.log(`[worker] ${describeWorkerReadiness(runtime.getState())}`);
  logger.info('worker-started', {
    environment: config.environment,
    state: runtime.getState(),
    prefix: runtime.prefix,
    emailTransport: emailConfig.transport,
  });

  return {
    runtime,
    stop: async () => {
      await runtime.shutdown();
      await database.close().catch(() => undefined);
      logger.info('worker-stopped', { state: runtime.getState() });
    },
  };
}
