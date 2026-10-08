import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { WorkspaceService } from './workspace-service.js';

export async function registerWorkspaceRoutes(app: FastifyInstance): Promise<void> {
  const service = new WorkspaceService(app.appContext.database.db);

  app.get(
    '/me/workspaces',
    {
      schema: {
        tags: ['workspaces'],
        summary: 'List current user workspaces',
        description: 'Returns workspaces where the authenticated user has membership.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const workspaces = await service.listMemberships(identity.userId);
      return { data: { workspaces } };
    },
  );
}
