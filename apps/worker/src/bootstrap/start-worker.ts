import { AiUsageEventsRepository, createDatabase } from '@project/db';
import {
  USAGE_PERSIST_JOB,
  createWorkerRuntime,
  loadQueueRuntimeConfig,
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

  const runtime = createWorkerRuntime({
    runtime: runtimeConfig,
    logger,
    additionalProcessors: {
      [USAGE_PERSIST_JOB]: async (payload) =>
        processUsagePersist(payload, {
          insertIdempotent: (input) => usageRepo.insertIdempotent(input),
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
