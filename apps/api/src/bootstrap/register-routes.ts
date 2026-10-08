import type { FastifyInstance } from 'fastify';

import { registerInfrastructureRoutes } from '../modules/infrastructure/routes.js';
import { registerHealthRoutes } from '../routes/health/health-routes.js';
import { registerV1Routes } from '../routes/v1/index.js';

/**
 * Explicit, deterministic route registration — no filesystem scanning.
 */
export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await registerHealthRoutes(app);
  await registerV1Routes(app);
  await registerInfrastructureRoutes(app);
}
