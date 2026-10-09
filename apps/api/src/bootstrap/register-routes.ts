import type { FastifyInstance } from 'fastify';

import { registerAuthRoutes } from '../modules/auth/register-auth-routes.js';
import { registerInfrastructureRoutes } from '../modules/infrastructure/routes.js';
import { registerRealtimeRoutes } from '../modules/realtime/index.js';
import { registerHealthRoutes } from '../routes/health/health-routes.js';
import { registerV1Routes } from '../routes/v1/index.js';

/**
 * Explicit, deterministic route registration — no filesystem scanning.
 */
export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await registerHealthRoutes(app);
  await registerAuthRoutes(app, app.auth);
  await registerV1Routes(app);
  await registerRealtimeRoutes(app);
  await registerInfrastructureRoutes(app);
}
