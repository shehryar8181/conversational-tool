import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { AUTH_BASE_PATH, buildAuthFetchRequest, fromNodeHeaders } from '@project/auth';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import { sessionIdParamsSchema } from './session-schemas.js';
import { SessionService } from './session-service.js';

/**
 * Clear Better Auth session cookies via the official sign-out handler.
 * Used when the caller revokes their current session.
 */
async function clearAuthCookies(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const host = request.headers.host ?? '127.0.0.1';
  const protocol = (request.headers['x-forwarded-proto'] as string | undefined) ?? 'http';
  const url = new URL(`${AUTH_BASE_PATH}/sign-out`, `${protocol}://${host}`);
  const headers = fromNodeHeaders(request.headers);
  const fetchRequest = buildAuthFetchRequest({
    url: url.toString(),
    method: 'POST',
    headers,
  });
  const response = await request.server.auth.handler(fetchRequest);
  const setCookies =
    typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  for (const cookie of setCookies) {
    void reply.header('set-cookie', cookie);
  }
}

export async function registerSessionRoutes(app: FastifyInstance): Promise<void> {
  const service = new SessionService(app.auth, app.appContext.database.db);

  app.get(
    '/me/sessions',
    {
      schema: {
        tags: ['sessions'],
        summary: 'List account sessions',
        description:
          'Returns safe metadata for the authenticated user sessions. Never returns session tokens.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      if (!request.authIdentity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const sessions = await service.list(request.headers);
      return { data: { sessions } };
    },
  );

  app.delete(
    '/me/sessions/:sessionId',
    {
      schema: {
        tags: ['sessions'],
        summary: 'Revoke a session',
        description: 'Revokes a session owned by the authenticated user.',
      },
      preHandler: requireAuthenticated,
    },
    async (request, reply) => {
      if (!request.authIdentity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = parseRequest(sessionIdParamsSchema, request.params);
      const result = await service.revokeById(request.headers, params.sessionId);
      if (result.wasCurrent) {
        await clearAuthCookies(request, reply);
      }
      return { data: { revoked: true, wasCurrent: result.wasCurrent } };
    },
  );

  app.post(
    '/me/sessions/revoke-others',
    {
      schema: {
        tags: ['sessions'],
        summary: 'Revoke other sessions',
        description: 'Revokes all sessions except the current authenticated session.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      if (!request.authIdentity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const result = await service.revokeOthers(request.headers);
      return { data: { status: result.status } };
    },
  );
}
