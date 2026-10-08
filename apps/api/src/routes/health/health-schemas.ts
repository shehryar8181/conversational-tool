/** OpenAPI / Fastify JSON Schema fragments for health routes. */

export const healthResponseSchema = {
  type: 'object',
  required: ['status', 'service', 'environment', 'dependencies'],
  properties: {
    status: { type: 'string', enum: ['ok', 'degraded', 'error'] },
    service: { type: 'string', enum: ['api'] },
    environment: { type: 'string', enum: ['development', 'test', 'production'] },
    dependencies: {
      type: 'object',
      required: ['database', 'redis'],
      properties: {
        database: { type: 'string', enum: ['ok', 'error'] },
        redis: { type: 'string', enum: ['ok', 'error'] },
      },
    },
  },
} as const;

export const livenessResponseSchema = {
  type: 'object',
  required: ['status', 'service', 'environment'],
  properties: {
    status: { type: 'string', enum: ['ok'] },
    service: { type: 'string', enum: ['api'] },
    environment: { type: 'string', enum: ['development', 'test', 'production'] },
  },
} as const;
