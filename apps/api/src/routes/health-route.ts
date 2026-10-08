import type { FastifyInstance } from 'fastify';

import { checkDatabaseHealth, type DatabaseHandle } from '@project/db';
import { healthStatusSchema } from '@project/validation';

import type { ApiConfig } from '../config/api-config.js';

export async function registerHealthRoute(
  app: FastifyInstance,
  config: ApiConfig,
  database: DatabaseHandle,
): Promise<void> {
  app.get('/health', async (_request, reply) => {
    const databaseHealth = await checkDatabaseHealth(database);
    const healthy = databaseHealth.status === 'ok';

    const payload = healthStatusSchema.parse({
      status: healthy ? 'ok' : 'error',
      service: config.serviceName,
      environment: config.environment,
      dependencies: {
        database: databaseHealth.status,
      },
    });

    if (!healthy) {
      return reply.status(503).send(payload);
    }

    return payload;
  });
}
