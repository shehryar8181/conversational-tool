import type { FastifyInstance } from 'fastify';

import { QueueError } from '@project/queue';

import { ApiError } from '../../errors/api-error.js';
import { parseRequest } from '../../lib/validate.js';
import { systemPingBodySchema } from '../../schemas/common-schemas.js';

/**
 * Development-only infrastructure diagnostics.
 * Not registered in production.
 */
export async function registerInfrastructureRoutes(app: FastifyInstance): Promise<void> {
  const { config, queueService } = app.appContext;

  if (config.environment === 'production') {
    return;
  }

  app.post(
    '/internal/system/ping',
    {
      schema: {
        tags: ['infrastructure'],
        summary: 'Enqueue system.ping (development only)',
        hide: true,
        body: {
          type: 'object',
          required: ['message'],
          properties: {
            message: { type: 'string', minLength: 1, maxLength: 200 },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string' },
              jobId: { type: 'string' },
              jobName: { type: 'string' },
              queueName: { type: 'string' },
            },
          },
        },
      },
    },
    async (request) => {
      const body = parseRequest(systemPingBodySchema, request.body);

      try {
        const enqueued = await queueService.enqueueSystemPing(body.message);
        return {
          status: 'queued',
          jobId: enqueued.jobId,
          jobName: enqueued.jobName,
          queueName: enqueued.queueName,
        };
      } catch (error) {
        if (error instanceof QueueError && error.code === 'INVALID_PAYLOAD') {
          throw new ApiError('VALIDATION_ERROR', 'Invalid system.ping payload.');
        }
        throw new ApiError('DEPENDENCY_UNAVAILABLE', 'Unable to enqueue background job.');
      }
    },
  );
}
