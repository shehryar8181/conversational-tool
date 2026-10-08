import './load-root-env.js';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { assertLocalRedisUrl, loadRedisConfig } from '@project/config';

import { createRedisHandle, type RedisClientHandle } from './client/factory.js';
import { checkRedisHealth } from './health/check-redis-health.js';

describe('Redis integration', () => {
  let handle: RedisClientHandle;

  beforeAll(async () => {
    const config = loadRedisConfig();
    assertLocalRedisUrl(config.redisUrl);
    handle = createRedisHandle('GENERAL', config);
    await handle.connect();
  });

  afterAll(async () => {
    if (handle) {
      await handle.close();
    }
  });

  it('connects and responds to PING', async () => {
    const reply = await handle.client.ping();
    expect(reply).toBe('PONG');
  });

  it('reports healthy via checkRedisHealth', async () => {
    const health = await checkRedisHealth(handle.client);
    expect(health.status).toBe('ok');
    expect(typeof health.latencyMs).toBe('number');
    expect(JSON.stringify(health)).not.toMatch(/redis:\/\/|password|REDIS_URL/i);
  });
});
