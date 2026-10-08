import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import {
  AUTH_BASE_PATH,
  buildAuthFetchRequest,
  forwardAuthResponse,
  fromNodeHeaders,
  requireAuthSession,
  type AuthInstance,
} from '@project/auth';

import { ApiError } from '../../errors/api-error.js';

/**
 * Mount Better Auth under /api/v1/auth/* and a protected probe route for session tests.
 */
export async function registerAuthRoutes(app: FastifyInstance, auth: AuthInstance): Promise<void> {
  await app.register(
    async (scope) => {
      scope.route({
        method: ['GET', 'POST'],
        url: '/*',
        schema: {
          tags: ['auth'],
          summary: 'Authentication handler',
          description:
            'Better Auth credential sign-in, session, verification, and credential-reset endpoints.',
          hide: false,
        },
        async handler(request: FastifyRequest, reply: FastifyReply) {
          const host = request.headers.host ?? '127.0.0.1';
          const protocol = (request.headers['x-forwarded-proto'] as string | undefined) ?? 'http';
          const url = new URL(request.url, `${protocol}://${host}`);

          const headers = fromNodeHeaders(request.headers);
          const fetchRequest = buildAuthFetchRequest({
            url: url.toString(),
            method: request.method,
            headers,
            body: request.body,
          });

          const response = await auth.handler(fetchRequest);
          return forwardAuthResponse(response, reply);
        },
      });
    },
    { prefix: AUTH_BASE_PATH },
  );

  /**
   * Protected probe used by integration tests and as the template for future modules.
   * Not a product feature surface.
   */
  app.get(
    '/api/v1/auth-probe/me',
    {
      schema: {
        tags: ['auth'],
        summary: 'Protected session probe',
        description: 'Returns the authenticated identity for the current session cookie.',
      },
      preHandler: async (request) => {
        const identity = await requireAuthSession(
          auth,
          request.server.appContext.database.db,
          request.headers,
        );
        request.authIdentity = identity;
      },
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED', 'Authentication is required.');
      }
      return {
        data: {
          userId: identity.userId,
          email: identity.email,
          displayName: identity.displayName,
          emailVerified: identity.emailVerified,
          sessionId: identity.sessionId,
        },
      };
    },
  );
}
