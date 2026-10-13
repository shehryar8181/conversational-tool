import { randomUUID } from 'node:crypto';

import { assertLocalRedisUrl, loadQueueConfig, loadRedisConfig } from '@project/config';

import { loadQueueRuntimeConfig } from '../config/queue-runtime-config.js';
import type { JobProcessor } from '../processors/registry.js';
import { createQueueManager, type QueueManager } from '../queues/queue-manager.js';
import { createWorkerRuntime, type WorkerRuntime } from '../worker/worker-runtime.js';

export interface TestQueueEnvironment {
  prefix: string;
  manager: QueueManager;
  worker: WorkerRuntime;
  close(): Promise<void>;
}

export interface CreateTestQueueEnvironmentOptions {
  /** Domain processors (e.g. usage.persist with a test database insert). */
  additionalProcessors?: ReadonlyMap<string, JobProcessor> | Record<string, JobProcessor>;
}

/**
 * Isolated queue/worker environment for integration tests.
 * Uses a unique QUEUE prefix under project:test to avoid collisions.
 */
export async function createTestQueueEnvironment(
  options: CreateTestQueueEnvironmentOptions = {},
): Promise<TestQueueEnvironment> {
  const redis = loadRedisConfig();
  assertLocalRedisUrl(redis.redisUrl);

  const baseQueue = loadQueueConfig({ test: true });
  const prefix = `${baseQueue.prefix}:${randomUUID().slice(0, 8)}`;

  const runtime = loadQueueRuntimeConfig({ test: true, enableTestJobs: true });
  runtime.queue = { ...runtime.queue, prefix };
  runtime.enableTestJobs = true;

  const manager = createQueueManager({ runtime, enableTestJobs: true });
  const worker = createWorkerRuntime({
    runtime,
    enableTestJobs: true,
    additionalProcessors: options.additionalProcessors,
  });

  await manager.connect();
  await worker.start();

  return {
    prefix,
    manager,
    worker,
    async close() {
      await worker.shutdown();
      try {
        await manager.obliterateSystemQueue();
      } catch {
        // Best-effort namespaced cleanup.
      }
      await manager.close();
    },
  };
}
