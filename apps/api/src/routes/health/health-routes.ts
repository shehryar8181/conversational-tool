import type { FastifyInstance } from 'fastify';

import { healthResponseSchema, livenessResponseSchema } from './health-schemas.js';

/**
 * Unversioned operational health endpoints.
 *
 * - GET /health       — composite readiness (M4-compatible)
 * - GET /health/live  — process liveness (no dependency checks)
 * - GET /health/ready — dependency readiness (PostgreSQL + Redis)
 */
export async function registerHealthRoutes(app: FastifyInstance): Promise<void> {
  const healthService = app.appContext.healthService;

  app.get(
    '/health/live',
    {
      schema: {
        tags: ['health'],
        summary: 'Liveness probe',
        description: 'Returns ok when the API process can respond. Does not check dependencies.',
        response: {
          200: livenessResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      reply.header('cache-control', 'no-store');
      return healthService.liveness();
    },
  );

  app.get(
    '/health/ready',
    {
      schema: {
        tags: ['health'],
        summary: 'Readiness probe',
        description: 'Checks required PostgreSQL and Redis dependencies.',
        response: {
          200: healthResponseSchema,
          503: healthResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      reply.header('cache-control', 'no-store');
      const result = await healthService.readiness();
      if (!result.healthy) {
        return reply.status(503).send(result.payload);
      }
      return result.payload;
    },
  );

  app.get(
    '/health',
    {
      schema: {
        tags: ['health'],
        summary: 'Composite health (backward compatible)',
        description: 'Same dependency checks as /health/ready. Preserved for M4 callers.',
        response: {
          200: healthResponseSchema,
          503: healthResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      reply.header('cache-control', 'no-store');
      const result = await healthService.health();
      if (!result.healthy) {
        return reply.status(503).send(result.payload);
      }
      return result.payload;
    },
  );
}
