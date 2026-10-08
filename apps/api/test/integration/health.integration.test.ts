import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDatabase } from '@project/db';

import {
  buildTestApp,
  stubQueue,
  stubRedis,
  type TestAppBundle,
} from '../helpers/build-test-app.js';

describe('API health endpoints', () => {
  let bundle: TestAppBundle;

  beforeAll(async () => {
    bundle = await buildTestApp();
  }, 60_000);

  afterAll(async () => {
    await bundle.close();
  });

  it('builds without listening on a TCP port', () => {
    expect(bundle.app.server.listening).toBe(false);
  });

  it('preserves M4 /health compatibility when dependencies are healthy', async () => {
    const response = await bundle.app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      service: 'api',
      environment: bundle.config.environment,
      dependencies: {
        database: 'ok',
        redis: 'ok',
      },
    });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('returns ready when dependencies are healthy', async () => {
    const response = await bundle.app.inject({ method: 'GET', url: '/health/ready' });
    expect(response.statusCode).toBe(200);
    expect(response.json().dependencies).toEqual({ database: 'ok', redis: 'ok' });
  });

  it('returns live without dependency checks', async () => {
    const response = await bundle.app.inject({ method: 'GET', url: '/health/live' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: 'ok',
      service: 'api',
    });
  });
});

describe('API health dependency failures', () => {
  it('keeps liveness ok when Redis is unhealthy', async () => {
    const config = (await import('../../src/config/api-config.js')).loadApiConfig();
    const database = createDatabase(config.database);
    const bundle = await buildTestApp({
      database,
      redisService: stubRedis('error'),
      queueService: stubQueue(),
      connectInfrastructure: false,
    });

    try {
      const live = await bundle.app.inject({ method: 'GET', url: '/health/live' });
      const ready = await bundle.app.inject({ method: 'GET', url: '/health/ready' });
      const health = await bundle.app.inject({ method: 'GET', url: '/health' });

      expect(live.statusCode).toBe(200);
      expect(ready.statusCode).toBe(503);
      expect(ready.json().dependencies.redis).toBe('error');
      expect(health.statusCode).toBe(503);
      expect(JSON.stringify(ready.json())).not.toMatch(/REDIS_URL|password|redis:\/\//i);
    } finally {
      await bundle.close();
    }
  }, 30_000);

  it('keeps liveness ok when database is unhealthy', async () => {
    const config = (await import('../../src/config/api-config.js')).loadApiConfig();
    const database = createDatabase({
      ...config.database,
      databaseUrl: 'postgresql://saas_dev:local_dev_only_change_me@127.0.0.1:1/conversational_tool',
      connectionTimeoutMs: 300,
    });
    const bundle = await buildTestApp({
      database,
      redisService: stubRedis('ok'),
      queueService: stubQueue(),
      connectInfrastructure: false,
    });

    try {
      const live = await bundle.app.inject({ method: 'GET', url: '/health/live' });
      const ready = await bundle.app.inject({ method: 'GET', url: '/health/ready' });

      expect(live.statusCode).toBe(200);
      expect(ready.statusCode).toBe(503);
      expect(ready.json().dependencies.database).toBe('error');
      expect(JSON.stringify(ready.json())).not.toMatch(/DATABASE_URL|password/i);
    } finally {
      await bundle.close();
    }
  }, 30_000);

  it('fails readiness when both dependencies are unhealthy', async () => {
    const config = (await import('../../src/config/api-config.js')).loadApiConfig();
    const database = createDatabase({
      ...config.database,
      databaseUrl: 'postgresql://saas_dev:local_dev_only_change_me@127.0.0.1:1/conversational_tool',
      connectionTimeoutMs: 300,
    });
    const bundle = await buildTestApp({
      database,
      redisService: stubRedis('error'),
      queueService: stubQueue(),
      connectInfrastructure: false,
    });

    try {
      const ready = await bundle.app.inject({ method: 'GET', url: '/health/ready' });
      expect(ready.statusCode).toBe(503);
      expect(ready.json().dependencies).toEqual({ database: 'error', redis: 'error' });
    } finally {
      await bundle.close();
    }
  }, 30_000);
});
