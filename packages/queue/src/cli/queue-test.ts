import '../load-root-env.js';

import { assertLocalRedisUrl } from '@project/config';

import { loadQueueRuntimeConfig } from '../config/queue-runtime-config.js';
import type { SystemPingResult } from '../jobs/system-ping.js';
import { createQueueManager } from '../queues/queue-manager.js';
import { createWorkerRuntime } from '../worker/worker-runtime.js';

async function main(): Promise<void> {
  const runtime = loadQueueRuntimeConfig({ test: true, enableTestJobs: false });
  assertLocalRedisUrl(runtime.redis.redisUrl);

  // Use an isolated ephemeral prefix for the CLI diagnostic run.
  const prefix = `${runtime.queue.prefix}:cli-${Date.now()}`;
  runtime.queue = { ...runtime.queue, prefix };

  const manager = createQueueManager({ runtime });
  const worker = createWorkerRuntime({ runtime });

  try {
    await manager.connect();
    await worker.start();

    if (worker.getState() !== 'READY') {
      throw new Error('Worker did not reach READY.');
    }

    const enqueued = await manager.enqueueSystemPing('queue:test');
    const result = await manager.waitForJobResult<SystemPingResult>(enqueued.jobId, 20_000);

    if (result.message !== 'queue:test' || !result.processedAt) {
      throw new Error('system.ping returned an unexpected result.');
    }

    console.log(
      JSON.stringify({
        status: 'ok',
        jobId: enqueued.jobId,
        queueName: enqueued.queueName,
        jobName: enqueued.jobName,
        result: {
          message: result.message,
          processedAt: result.processedAt,
        },
      }),
    );

    await manager.removeJob(enqueued.jobId).catch(() => undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'queue:test failed';
    console.error(`[queue:test] ${message}`);
    console.error('[queue:test] Ensure Redis is up (`pnpm infra:up`) and retry.');
    process.exitCode = 1;
  } finally {
    await worker.shutdown().catch(() => undefined);
    try {
      await manager.obliterateSystemQueue();
    } catch {
      // ignore
    }
    await manager.close().catch(() => undefined);
  }
}

void main();
