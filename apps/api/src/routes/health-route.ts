import type { FastifyInstance } from 'fastify';

import { healthStatusSchema } from '@project/validation';

import type { ApiConfig } from '../config/api-config.js';

export async function registerHealthRoute(app: FastifyInstance, config: ApiConfig): Promise<void> {
  app.get('/health', async () => {
    const payload = healthStatusSchema.parse({
      status: 'ok',
      service: config.serviceName,
      environment: config.environment,
    });

    return payload;
  });
}
