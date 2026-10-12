import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';

import {
  bindObservabilityContext,
  enterObservabilityContext,
  sanitizeCorrelationId,
} from '@project/telemetry';

import { createRequestId, sanitizeIncomingRequestId } from '../lib/request-id.js';

const REQUEST_ID_HEADER = 'x-request-id';

const requestContextPlugin: FastifyPluginAsync = async (app) => {
  app.addHook('onRequest', async (request, reply) => {
    const incoming = sanitizeIncomingRequestId(request.headers[REQUEST_ID_HEADER]);
    if (incoming) {
      request.id = incoming;
    }
    reply.header(REQUEST_ID_HEADER, request.id);
    reply.header('cache-control', 'no-store');

    const correlationId = sanitizeCorrelationId(request.id) ?? createRequestId();
    const routeTemplate =
      typeof request.routeOptions?.url === 'string'
        ? `${request.method} ${request.routeOptions.url}`
        : undefined;

    enterObservabilityContext(
      bindObservabilityContext({
        correlationId,
        service: app.appContext?.config?.serviceName ?? 'api',
        routeTemplate,
      }),
    );
  });
};

export async function registerRequestContext(app: FastifyInstance): Promise<void> {
  await app.register(fp(requestContextPlugin));
}

export function createGenReqId(): () => string {
  return () => createRequestId();
}

export { REQUEST_ID_HEADER };
