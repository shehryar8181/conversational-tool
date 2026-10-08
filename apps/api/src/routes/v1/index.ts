import type { FastifyInstance } from 'fastify';

import { API_V1_PREFIX } from './route-context.js';

/**
 * Versioned customer-facing API boundary.
 * M5 registers the prefix only — product modules arrive in later milestones.
 */
export async function registerV1Routes(app: FastifyInstance): Promise<void> {
  await app.register(
    async (v1) => {
      v1.get(
        '/',
        {
          schema: {
            tags: ['infrastructure'],
            summary: 'API v1 root',
            description: 'Versioned API boundary. Product routes are not implemented in M5.',
            response: {
              200: {
                type: 'object',
                required: ['data'],
                properties: {
                  data: {
                    type: 'object',
                    required: ['version', 'status'],
                    properties: {
                      version: { type: 'string' },
                      status: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
        async () => ({
          data: {
            version: 'v1',
            status: 'ready',
          },
        }),
      );
    },
    { prefix: API_V1_PREFIX },
  );
}
