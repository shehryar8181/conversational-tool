import { createConsoleLogger } from '@project/telemetry';

import { loadWorkerConfig } from './config/worker-config.js';

export function startWorker(): { stop: () => void } {
  const config = loadWorkerConfig();
  const logger = createConsoleLogger(config.serviceName);

  console.log(`[worker] started in ${config.environment} (no queues configured in M1)`);
  logger.info('worker-started', { environment: config.environment });

  return {
    stop: () => {
      console.log('[worker] stopped');
      logger.info('worker-stopped');
    },
  };
}

const isDirectRun =
  process.argv[1]?.endsWith('worker.ts') || process.argv[1]?.endsWith('worker.js');

if (isDirectRun) {
  const handle = startWorker();

  const shutdown = (): void => {
    handle.stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
