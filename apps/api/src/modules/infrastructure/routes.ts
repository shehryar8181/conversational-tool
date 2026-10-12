import { timingSafeEqual } from 'node:crypto';

import type { FastifyInstance, FastifyRequest } from 'fastify';

import { QueueError } from '@project/queue';

import { ApiError } from '../../errors/api-error.js';
import { parseRequest } from '../../lib/validate.js';
import { systemPingBodySchema } from '../../schemas/common-schemas.js';

/**
 * Development-only infrastructure diagnostics.
 * Not registered in production. Requires INTERNAL_SYSTEM_TOKEN when set;
 * otherwise restricted to loopback clients (M49).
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
      assertInternalDiagnosticsAccess(request);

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

function assertInternalDiagnosticsAccess(request: FastifyRequest): void {
  const expected = process.env.INTERNAL_SYSTEM_TOKEN?.trim();
  if (expected) {
    const provided = request.headers['x-internal-token'];
    if (typeof provided !== 'string') {
      throw new ApiError('UNAUTHENTICATED', 'Internal diagnostics require x-internal-token.');
    }
    const expectedBuf = Buffer.from(expected);
    const providedBuf = Buffer.from(provided);
    if (
      expectedBuf.length !== providedBuf.length ||
      !timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new ApiError('UNAUTHENTICATED', 'Internal diagnostics token rejected.');
    }
    return;
  }

  if (!isLoopbackAddress(request.ip)) {
    throw new ApiError(
      'FORBIDDEN',
      'Internal diagnostics are limited to loopback unless INTERNAL_SYSTEM_TOKEN is configured.',
    );
  }
}

function isLoopbackAddress(ip: string | undefined): boolean {
  if (!ip) {
    return false;
  }
  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === '::ffff:127.0.0.1' ||
    ip === 'localhost'
  );
}
