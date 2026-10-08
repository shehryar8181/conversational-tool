import { afterAll, describe, expect, it } from 'vitest';

import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
loadDotenv({ path: path.join(repoRoot, '.env') });

import { createQueueManager, loadQueueRuntimeConfig, type SystemPingResult } from '@project/queue';
import { assertLocalRedisUrl } from '@project/config';
import { randomUUID } from 'node:crypto';

import { startWorkerProcess } from './bootstrap/start-worker.js';

describe('worker process', () => {
  let stop: (() => Promise<void>) | undefined;

  afterAll(async () => {
    if (stop) {
      await stop();
    }
  });

  it('loads config, reaches READY, processes system.ping, and shuts down', async () => {
    const runtime = loadQueueRuntimeConfig({ test: true });
    assertLocalRedisUrl(runtime.redis.redisUrl);
    const prefix = `${runtime.queue.prefix}:worker-app-${randomUUID().slice(0, 8)}`;

    // Override env-backed prefix for this process by mutating runtime used via direct manager.
    // The worker process uses default config; we drive jobs with a matching manager/worker pair
    // through startWorkerProcess which uses development prefix. For isolation, use package APIs.
    const { createWorkerRuntime } = await import('@project/queue');
    runtime.queue = { ...runtime.queue, prefix };

    const worker = createWorkerRuntime({ runtime });
    const manager = createQueueManager({ runtime });
    await manager.connect();
    await worker.start();
    expect(worker.getState()).toBe('READY');

    const enqueued = await manager.enqueueSystemPing('worker-app');
    const result = await manager.waitForJobResult<SystemPingResult>(enqueued.jobId, 45_000);
    expect(result.message).toBe('worker-app');

    await worker.shutdown();
    expect(worker.getState()).toBe('STOPPED');
    await manager.obliterateSystemQueue().catch(() => undefined);
    await manager.close();
  }, 60_000);

  it('startWorkerProcess reaches READY with Redis', async () => {
    const handle = await startWorkerProcess();
    stop = handle.stop;
    expect(handle.runtime.getState()).toBe('READY');
    await handle.stop();
    expect(handle.runtime.getState()).toBe('STOPPED');
    stop = undefined;
  }, 60_000);
});
