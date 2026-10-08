import Fastify from 'fastify';

import type { DatabaseHandle } from '@project/db';

import type { ApiConfig } from './config/api-config.js';
import { registerInfrastructureRoutes } from './modules/infrastructure/routes.js';
import { registerHealthRoute } from './routes/health-route.js';
import type { ApiQueueService } from './services/queue-service.js';
import type { ApiRedisService } from './services/redis-service.js';

export interface BuildAppOptions {
  config: ApiConfig;
  database: DatabaseHandle;
  redisService: ApiRedisService;
  queueService: ApiQueueService;
}

export async function buildApp({ config, database, redisService, queueService }: BuildAppOptions) {
  const app = Fastify({
    logger: false,
  });

  await registerHealthRoute(app, config, database, redisService);
  await registerInfrastructureRoutes(app, config, queueService);

  return app;
}
