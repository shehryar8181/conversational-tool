import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { toAdminMeResponse } from './admin-me-service.js';
import { requireAdminPermission, requireAdminPrincipal } from './require-admin.js';

export async function registerAdminRoutes(app: FastifyInstance): Promise<void> {
  await app.register(
    async (admin) => {
      admin.get(
        '/me',
        {
          schema: {
            tags: ['admin'],
            summary: 'Get current administrator identity',
            description:
              'Returns the authenticated administrator identity, role, and server-resolved permissions.',
          },
          preHandler: [requireAdminPrincipal, requireAdminPermission('admin:access')],
        },
        async (request) => {
          const principal = request.adminPrincipal;
          if (!principal) {
            throw new ApiError('FORBIDDEN');
          }
          return { data: toAdminMeResponse(principal) };
        },
      );
    },
    { prefix: '/admin' },
  );
}
