import { registerWorkerShutdown } from './bootstrap/shutdown-worker.js';
import { startWorkerProcess } from './bootstrap/start-worker.js';

export async function startWorker(): Promise<{ stop: () => Promise<void> }> {
  const handle = await startWorkerProcess();
  return {
    stop: handle.stop,
  };
}

const isDirectRun =
  process.argv[1]?.endsWith('worker.ts') || process.argv[1]?.endsWith('worker.js');

if (isDirectRun) {
  startWorkerProcess()
    .then((handle) => {
      registerWorkerShutdown(handle);
    })
    .catch(() => {
      process.exitCode = 1;
    });
}
