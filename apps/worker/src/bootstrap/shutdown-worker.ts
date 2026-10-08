import type { StartedWorker } from './start-worker.js';

export function registerWorkerShutdown(handle: StartedWorker): void {
  let shuttingDown = false;

  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`[worker] shutting down (${signal})`);
    try {
      await handle.stop();
    } catch {
      // Avoid noisy stack traces during normal shutdown.
    }
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}
