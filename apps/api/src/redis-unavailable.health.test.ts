import './load-test-env.js';

import { afterAll, describe, expect, it } from 'vitest';

import { createDatabase, type DatabaseHandle } from '@project/db';

import { buildApp } from './app.js';
import { loadApiConfig } from './config/api-config.js';
import { ApiQueueService } from './services/queue-service.js';
import { ApiRedisService } from './services/redis-service.js';

describe('API /health with unavailable Redis', () => {
  let database: DatabaseHandle;
  let app: Awaited<ReturnType<typeof buildApp>>;

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (database) {
      await database.close();
    }
  });

  it('returns 503 and does not claim redis ok', async () => {
    const config = loadApiConfig();
    database = createDatabase(config.database);

    // Stub Redis health failure without waiting on TCP timeouts.
    const redisService = {
      connect: async () => undefined,
      health: async () => ({ status: 'error' as const }),
      close: async () => undefined,
    } as ApiRedisService;

    const queueService = {
      connect: async () => undefined,
      close: async () => undefined,
    } as ApiQueueService;

    app = await buildApp({ config, database, redisService, queueService });

    const response = await app.inject({ method: 'GET', url: '/health' });
    const body = response.json() as {
      status: string;
      dependencies: { database: string; redis: string };
    };

    expect(response.statusCode).toBe(503);
    expect(body.status).toBe('error');
    expect(body.dependencies.redis).toBe('error');
    expect(body.dependencies.database).toBe('ok');
    expect(JSON.stringify(body)).not.toMatch(/REDIS_URL|password|redis:\/\//i);
  }, 30_000);
});
