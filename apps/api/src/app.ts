import Fastify from 'fastify';

import type { ApiConfig } from './config/api-config.js';
import { registerHealthRoute } from './routes/health-route.js';

export async function buildApp(config: ApiConfig) {
  const app = Fastify({
    logger: false,
  });

  await registerHealthRoute(app, config);

  return app;
}
