import './load-test-env.js';

import { afterAll, describe, expect, it } from 'vitest';

import { createDatabase, type DatabaseHandle } from '@project/db';

import { buildApp } from './app.js';
import { loadApiConfig } from './config/api-config.js';
import { ApiQueueService } from './services/queue-service.js';
import { createApiRedisService, type ApiRedisService } from './services/redis-service.js';

describe('API /health with unavailable database', () => {
  let database: DatabaseHandle;
  let redisService: ApiRedisService;
  let queueService: ApiQueueService;
  let app: Awaited<ReturnType<typeof buildApp>>;

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (redisService) {
      await redisService.close();
    }
    if (database) {
      await database.close();
    }
  });

  it('returns 503 and does not claim database ok', async () => {
    const config = loadApiConfig();
    database = createDatabase({
      ...config.database,
      databaseUrl: 'postgresql://saas_dev:local_dev_only_change_me@127.0.0.1:1/conversational_tool',
      connectionTimeoutMs: 300,
    });
    redisService = createApiRedisService(config.redis);
    await redisService.connect();
    // Queue producer is unused by /health — avoid extra Redis work in this test.
    queueService = {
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
    expect(body.dependencies.database).toBe('error');
    expect(body.dependencies.redis).toBe('ok');
    expect(JSON.stringify(body)).not.toMatch(/password|DATABASE_URL|REDIS_URL/i);
  }, 30_000);
});
