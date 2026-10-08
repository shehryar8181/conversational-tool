import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import { AccountService } from './account-service.js';
import { updateAccountProfileSchema } from './account-schemas.js';

export async function registerAccountRoutes(app: FastifyInstance): Promise<void> {
  const service = new AccountService(app.appContext.database.db);

  app.get(
    '/me',
    {
      schema: {
        tags: ['account'],
        summary: 'Get current account profile',
        description: 'Returns the authenticated user profile and reconciles personal workspace.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const profile = await service.getProfile(identity.userId);
      return { data: profile };
    },
  );

  app.patch(
    '/me',
    {
      schema: {
        tags: ['account'],
        summary: 'Update current account profile',
        description: 'Updates allowlisted profile fields for the authenticated user.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const body = parseRequest(updateAccountProfileSchema, request.body);
      const profile = await service.updateProfile(identity.userId, body);
      return { data: profile };
    },
  );
}
