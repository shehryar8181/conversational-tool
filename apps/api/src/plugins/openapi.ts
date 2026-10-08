import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';

import type { ApiConfig } from '../config/api-config.js';

export async function registerOpenApi(app: FastifyInstance, config: ApiConfig): Promise<void> {
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Conversational Tool API',
        description:
          'Backend HTTP API foundation (under development). Product routes are introduced in later milestones.',
        version: '0.1.0',
      },
      tags: [
        { name: 'health', description: 'Liveness, readiness, and composite health' },
        { name: 'infrastructure', description: 'Development-only infrastructure diagnostics' },
      ],
      components: {
        schemas: {
          ApiError: {
            type: 'object',
            required: ['error'],
            properties: {
              error: {
                type: 'object',
                required: ['code', 'message'],
                properties: {
                  code: {
                    type: 'string',
                    enum: [
                      'VALIDATION_ERROR',
                      'NOT_FOUND',
                      'CONFLICT',
                      'UNAUTHENTICATED',
                      'FORBIDDEN',
                      'RATE_LIMITED',
                      'DEPENDENCY_UNAVAILABLE',
                      'PAYLOAD_TOO_LARGE',
                      'BAD_REQUEST',
                      'INTERNAL_ERROR',
                    ],
                  },
                  message: { type: 'string' },
                  requestId: { type: 'string' },
                  details: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        path: { type: 'string' },
                        message: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
          },
          HealthStatus: {
            type: 'object',
            required: ['status', 'service', 'environment'],
            properties: {
              status: { type: 'string', enum: ['ok', 'degraded', 'error'] },
              service: { type: 'string', enum: ['api'] },
              environment: { type: 'string', enum: ['development', 'test', 'production'] },
              dependencies: {
                type: 'object',
                properties: {
                  database: { type: 'string', enum: ['ok', 'error'] },
                  redis: { type: 'string', enum: ['ok', 'error'] },
                },
              },
            },
          },
          LivenessStatus: {
            type: 'object',
            required: ['status', 'service', 'environment'],
            properties: {
              status: { type: 'string', enum: ['ok'] },
              service: { type: 'string', enum: ['api'] },
              environment: { type: 'string', enum: ['development', 'test', 'production'] },
            },
          },
        },
      },
    },
  });

  if (config.docsEnabled) {
    await app.register(swaggerUi, {
      routePrefix: '/documentation',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: false,
      },
      staticCSP: true,
    });
  } else {
    // Keep OpenAPI JSON available when the UI is disabled (e.g. production).
    app.get(
      '/documentation/json',
      {
        schema: { hide: true },
      },
      async () => app.swagger(),
    );
  }
}
