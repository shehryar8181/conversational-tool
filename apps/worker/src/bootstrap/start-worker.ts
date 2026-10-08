import { createWorkerRuntime, loadQueueRuntimeConfig, type WorkerRuntime } from '@project/queue';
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

  const runtime = createWorkerRuntime({
    runtime: runtimeConfig,
    logger,
  });

  try {
    await runtime.start();
  } catch (error) {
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
      logger.info('worker-stopped', { state: runtime.getState() });
    },
  };
}
