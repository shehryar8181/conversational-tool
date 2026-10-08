import './../helpers/load-test-env.js';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';

import { assertLocalRedisUrl } from '@project/config';
import {
  createQueueManager,
  createWorkerRuntime,
  loadQueueRuntimeConfig,
  type QueueManager,
  type SystemPingResult,
  type WorkerRuntime,
} from '@project/queue';

import { ApiQueueService } from '../../src/services/queue-service.js';

describe('API queue service', () => {
  let manager: QueueManager;
  let worker: WorkerRuntime;
  let service: ApiQueueService;

  beforeAll(async () => {
    const runtime = loadQueueRuntimeConfig({ test: true, enableTestJobs: true });
    assertLocalRedisUrl(runtime.redis.redisUrl);
    runtime.queue = {
      ...runtime.queue,
      prefix: `${runtime.queue.prefix}:api-${randomUUID().slice(0, 8)}`,
    };

    manager = createQueueManager({ runtime, enableTestJobs: true });
    worker = createWorkerRuntime({ runtime, enableTestJobs: true });
    service = new ApiQueueService(manager);

    await service.connect();
    await worker.start();
  }, 60_000);

  afterAll(async () => {
    await worker?.shutdown();
    try {
      await manager?.obliterateSystemQueue();
    } catch {
      // ignore
    }
    await service?.close();
  });

  it('enqueues system.ping through the API queue service without exposing BullMQ types', async () => {
    const enqueued = await service.enqueueSystemPing('api-service');
    expect(enqueued.jobId).toBeTruthy();
    expect(enqueued.jobName).toBe('system.ping');
    expect(enqueued).not.toHaveProperty('opts');

    const result = await service.waitForSystemPingResult(enqueued.jobId, 20_000);
    expect(result).toMatchObject<SystemPingResult>({
      message: 'api-service',
      processedAt: expect.any(String) as unknown as string,
    });
  }, 60_000);
});
