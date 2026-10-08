import './load-test-env.js';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDatabase, type DatabaseHandle } from '@project/db';

import { buildApp } from './app.js';
import { loadApiConfig } from './config/api-config.js';
import { createApiQueueService, type ApiQueueService } from './services/queue-service.js';
import { createApiRedisService, type ApiRedisService } from './services/redis-service.js';

describe('API /health', () => {
  let database: DatabaseHandle;
  let redisService: ApiRedisService;
  let queueService: ApiQueueService;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let config: ReturnType<typeof loadApiConfig>;

  beforeAll(async () => {
    config = loadApiConfig();
    database = createDatabase(config.database);
    redisService = createApiRedisService(config.redis);
    queueService = createApiQueueService();
    await redisService.connect();
    await queueService.connect();
    app = await buildApp({ config, database, redisService, queueService });
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (queueService) {
      await queueService.close();
    }
    if (redisService) {
      await redisService.close();
    }
    if (database) {
      await database.close();
    }
  });

  it('returns 200 with database and redis ok when dependencies are available', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      service: 'api',
      environment: config.environment,
      dependencies: {
        database: 'ok',
        redis: 'ok',
      },
    });
    expect(response.body).not.toMatch(/REDIS_URL|redis:\/\/|password/i);
  });
});

describe('API configuration', () => {
  it('fails clearly when DATABASE_URL is missing', () => {
    const previous = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    try {
      expect(() => loadApiConfig()).toThrow(/DATABASE_URL is missing/);
    } finally {
      if (previous === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previous;
      }
    }
  });

  it('fails clearly when REDIS_URL is missing', () => {
    const previous = process.env.REDIS_URL;
    delete process.env.REDIS_URL;

    try {
      expect(() => loadApiConfig()).toThrow(/REDIS_URL is missing/);
    } finally {
      if (previous === undefined) {
        delete process.env.REDIS_URL;
      } else {
        process.env.REDIS_URL = previous;
      }
    }
  });

  it('fails clearly when DATABASE_URL is malformed without echoing credentials', () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'not-a-url';

    try {
      expect(() => loadApiConfig()).toThrow(/DATABASE_URL is malformed/);
      try {
        loadApiConfig();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        expect(message).not.toMatch(/password|local_dev|saas_dev/i);
      }
    } finally {
      if (previous === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = previous;
      }
    }
  });
});
