import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { createFeatureFlagService } from './create-feature-flag-service.js';

/**
 * Read-only effective feature flags for the signed-in account.
 * Does not accept client-supplied flag values or account ids.
 */
export async function registerFeatureFlagRoutes(app: FastifyInstance): Promise<void> {
  const flags = createFeatureFlagService(app.appContext.config.featureFlags);

  app.get(
    '/me/features',
    {
      schema: {
        tags: ['feature-flags'],
        summary: 'Get client-visible feature flags for the signed-in account',
        description:
          'Presentation only. Server enforcement remains authoritative; clients cannot enable features via this response.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const features = flags.listClientVisible({ userId: identity.userId });
      return { data: { features } };
    },
  );
}
