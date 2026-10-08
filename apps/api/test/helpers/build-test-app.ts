import './load-test-env.js';

import type { FastifyInstance } from 'fastify';

import { createDatabase, type DatabaseHandle } from '@project/db';

import { buildApp } from '../../src/bootstrap/build-app.js';
import { loadApiConfig, type ApiConfig } from '../../src/config/api-config.js';
import { createApiQueueService, type ApiQueueService } from '../../src/services/queue-service.js';
import { createApiRedisService, type ApiRedisService } from '../../src/services/redis-service.js';

export interface TestAppBundle {
  app: FastifyInstance;
  config: ApiConfig;
  database: DatabaseHandle;
  redisService: ApiRedisService;
  queueService: ApiQueueService;
  close(): Promise<void>;
}

export interface BuildTestAppOptions {
  config?: Partial<ApiConfig>;
  database?: DatabaseHandle;
  redisService?: ApiRedisService;
  queueService?: ApiQueueService;
  connectInfrastructure?: boolean;
  docsEnabled?: boolean;
  environment?: ApiConfig['environment'];
}

export async function buildTestApp(options: BuildTestAppOptions = {}): Promise<TestAppBundle> {
  const base = loadApiConfig();
  const environment = options.environment ?? options.config?.environment ?? base.environment;
  const config: ApiConfig = {
    ...base,
    ...options.config,
    environment,
    docsEnabled:
      options.docsEnabled ??
      options.config?.docsEnabled ??
      (environment === 'production' ? false : base.docsEnabled),
  };

  const database = options.database ?? createDatabase(config.database);
  const redisService = options.redisService ?? createApiRedisService(config.redis);
  const queueService = options.queueService ?? createApiQueueService();

  if (options.connectInfrastructure !== false) {
    if (!options.redisService) {
      await redisService.connect();
    }
    if (!options.queueService) {
      await queueService.connect();
    }
  }

  const app = await buildApp({
    config,
    database,
    redisService,
    queueService,
    enableHttpLogger: false,
  });

  return {
    app,
    config,
    database,
    redisService,
    queueService,
    async close() {
      await app.close();
      await queueService.close().catch(() => undefined);
      await redisService.close().catch(() => undefined);
      await database.close().catch(() => undefined);
    },
  };
}

export function stubRedis(status: 'ok' | 'error' = 'ok'): ApiRedisService {
  return {
    connect: async () => undefined,
    health: async () => (status === 'ok' ? { status: 'ok', latencyMs: 1 } : { status: 'error' }),
    close: async () => undefined,
  } as ApiRedisService;
}

export function stubQueue(): ApiQueueService {
  return {
    connect: async () => undefined,
    close: async () => undefined,
    enqueueSystemPing: async () => {
      throw new Error('not used');
    },
    waitForSystemPingResult: async () => {
      throw new Error('not used');
    },
    getManager: () => {
      throw new Error('not used');
    },
  } as unknown as ApiQueueService;
}
