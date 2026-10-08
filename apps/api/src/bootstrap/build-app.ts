import Fastify, { type FastifyInstance } from 'fastify';

import { createConsoleLogger, type Logger } from '@project/telemetry';
import type { DatabaseHandle } from '@project/db';

import type { ApiConfig } from '../config/api-config.js';
import type { AppContext } from '../context/app-context.js';
import { createGenReqId } from '../plugins/request-context.js';
import { createHealthService } from '../services/health-service.js';
import type { ApiQueueService } from '../services/queue-service.js';
import type { ApiRedisService } from '../services/redis-service.js';
import { registerPlugins } from './register-plugins.js';
import { registerRoutes } from './register-routes.js';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["set-cookie"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.token',
  '*.access_token',
  '*.refresh_token',
  '*.apiKey',
  '*.api_key',
  '*.DATABASE_URL',
  '*.REDIS_URL',
  '*.OPENAI_API_KEY',
  '*.GEMINI_API_KEY',
  '*.STRIPE_SECRET_KEY',
  '*.STRIPE_WEBHOOK_SECRET',
];

export interface BuildAppOptions {
  config: ApiConfig;
  database: DatabaseHandle;
  redisService: ApiRedisService;
  queueService: ApiQueueService;
  logger?: Logger;
  /** When false, disable Fastify's Pino logger (useful for quiet unit tests). */
  enableHttpLogger?: boolean;
}

/**
 * Create and configure the Fastify application without listening on a port.
 */
export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { config, database, redisService, queueService } = options;
  const logger = options.logger ?? createConsoleLogger(config.serviceName);
  const enableHttpLogger = options.enableHttpLogger ?? config.environment !== 'test';

  const app = Fastify({
    genReqId: createGenReqId(),
    requestIdHeader: false,
    bodyLimit: config.bodyLimitBytes,
    pluginTimeout: 30_000,
    logger: enableHttpLogger
      ? {
          level: config.logLevel,
          redact: {
            paths: REDACT_PATHS,
            censor: '[Redacted]',
          },
          serializers: {
            req(request) {
              return {
                method: request.method,
                url: request.url,
                requestId: request.id,
              };
            },
          },
        }
      : false,
  });

  const healthService = createHealthService(config, database, redisService);

  const context: AppContext = {
    config,
    logger,
    database,
    redisService,
    queueService,
    healthService,
  };

  app.decorate('appContext', context);

  await registerPlugins(app, config);
  await registerRoutes(app);

  return app;
}
