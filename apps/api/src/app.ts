import Fastify from 'fastify';

import type { DatabaseHandle } from '@project/db';

import type { ApiConfig } from './config/api-config.js';
import { registerHealthRoute } from './routes/health-route.js';

export interface BuildAppOptions {
  config: ApiConfig;
  database: DatabaseHandle;
}

export async function buildApp({ config, database }: BuildAppOptions) {
  const app = Fastify({
    logger: false,
  });

  await registerHealthRoute(app, config, database);

  return app;
}
