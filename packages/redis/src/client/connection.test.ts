import { describe, expect, it } from 'vitest';

import type { RedisConfig } from '@project/config';

import { createRedisOptions } from './connection.js';

const baseConfig: RedisConfig = {
  redisUrl: 'redis://127.0.0.1:6379',
  connectTimeoutMs: 5_000,
  commandTimeoutMs: 3_000,
  retryLimit: 3,
  logCommands: false,
};

describe('createRedisOptions (Phase 5 adversarial)', () => {
  it('caps producer/general reconnect attempts to avoid unbounded retry storms', () => {
    const producer = createRedisOptions(baseConfig, 'QUEUE_PRODUCER');
    const general = createRedisOptions(baseConfig, 'GENERAL');

    expect(producer.maxRetriesPerRequest).toBe(1);
    expect(general.maxRetriesPerRequest).toBe(1);

    expect(producer.retryStrategy?.(1)).toBeTypeOf('number');
    expect(producer.retryStrategy?.(3)).toBeTypeOf('number');
    expect(producer.retryStrategy?.(4)).toBeNull();
    expect(general.retryStrategy?.(4)).toBeNull();
  });

  it('keeps the worker reconnecting after Redis restarts', () => {
    const worker = createRedisOptions(baseConfig, 'WORKER');
    expect(worker.maxRetriesPerRequest).toBeNull();
    expect(worker.retryStrategy?.(1)).toBeTypeOf('number');
    expect(worker.retryStrategy?.(100)).toBeTypeOf('number');
    expect(worker.retryStrategy?.(100)).toBeLessThanOrEqual(5_000);
  });
});
