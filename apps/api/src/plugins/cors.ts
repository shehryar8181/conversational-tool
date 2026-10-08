import cors from '@fastify/cors';
import type { FastifyInstance } from 'fastify';

import type { ApiConfig } from '../config/api-config.js';
import { REQUEST_ID_HEADER } from './request-context.js';

export async function registerCors(app: FastifyInstance, config: ApiConfig): Promise<void> {
  // Credentialed CORS is limited to the explicit allowlist (never '*').
  const allowlist = new Set([...config.corsOrigins, ...config.auth.trustedOrigins]);

  await app.register(cors, {
    origin(origin, callback) {
      // Non-browser clients (no Origin) are not subject to CORS.
      if (!origin) {
        callback(null, true);
        return;
      }
      callback(null, allowlist.has(origin));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', REQUEST_ID_HEADER],
    exposedHeaders: [REQUEST_ID_HEADER, 'X-Retry-After'],
    credentials: true,
    maxAge: 600,
  });
}
