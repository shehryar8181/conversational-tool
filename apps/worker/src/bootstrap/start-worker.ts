import { loadEmailConfig } from '@project/config';
import {
  AiUsageEventsRepository,
  NotificationDeliveriesRepository,
  createDatabase,
  processPrivacyDeletionRequest,
  processPrivacyExportRequest,
  processPrivacyRetentionPass,
} from '@project/db';
import {
  createEmailTransport,
  createNotificationService,
  type NotificationDeliveryStore,
} from '@project/notifications';
import {
  NOTIFICATION_EMAIL_DELIVER_JOB,
  PRIVACY_EXPORT_JOB,
  PRIVACY_PURGE_JOB,
  PRIVACY_RETENTION_JOB,
  USAGE_PERSIST_JOB,
  createQueueManager,
  createWorkerRuntime,
  loadQueueRuntimeConfig,
  processNotificationEmailDeliver,
  processPrivacyExport,
  processPrivacyPurge,
  processPrivacyRetention,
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
      [PRIVACY_EXPORT_JOB]: async (payload) =>
        processPrivacyExport(payload, {
          processExportRequest: (input) => processPrivacyExportRequest(database.db, input),
        }),
      [PRIVACY_PURGE_JOB]: async (payload) =>
        processPrivacyPurge(payload, {
          processDeletionRequest: (input) => processPrivacyDeletionRequest(database.db, input),
        }),
      [PRIVACY_RETENTION_JOB]: async (payload) =>
        processPrivacyRetention(payload, {
          runRetentionCleanup: () => processPrivacyRetentionPass(database.db),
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

  // Ensure hourly retention cleanup is scheduled (idempotent repeatable job id).
  const scheduleManager = createQueueManager({ runtime: runtimeConfig });
  try {
    await scheduleManager.connect();
    await scheduleManager.enqueuePrivacyRetentionCleanup();
    logger.info('privacy-retention-scheduled', { everyMs: 60 * 60 * 1000 });
  } catch (error) {
    logger.error('privacy-retention-schedule-failed', {
      message: error instanceof Error ? error.message : 'unknown',
    });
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
      await scheduleManager.close().catch(() => undefined);
      await runtime.shutdown();
      await database.close().catch(() => undefined);
      logger.info('worker-stopped', { state: runtime.getState() });
    },
  };
}
