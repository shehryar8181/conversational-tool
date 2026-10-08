import type { FastifyInstance } from 'fastify';

import { QueueError } from '@project/queue';

import type { ApiConfig } from '../../config/api-config.js';
import type { ApiQueueService } from '../../services/queue-service.js';

/**
 * Development-only infrastructure diagnostics.
 * Not registered in production.
 */
export async function registerInfrastructureRoutes(
  app: FastifyInstance,
  config: ApiConfig,
  queueService: ApiQueueService,
): Promise<void> {
  if (config.environment === 'production') {
    return;
  }

  app.post('/internal/system/ping', async (request, reply) => {
    const body = request.body as { message?: unknown } | null;
    const message = typeof body?.message === 'string' ? body.message : '';

    try {
      const enqueued = await queueService.enqueueSystemPing(message);
      return {
        status: 'queued',
        jobId: enqueued.jobId,
        jobName: enqueued.jobName,
        queueName: enqueued.queueName,
      };
    } catch (error) {
      if (error instanceof QueueError && error.code === 'INVALID_PAYLOAD') {
        return reply.status(400).send({
          status: 'error',
          message: 'Invalid system.ping payload.',
        });
      }

      return reply.status(503).send({
        status: 'error',
        message: 'Unable to enqueue background job.',
      });
    }
  });
}
