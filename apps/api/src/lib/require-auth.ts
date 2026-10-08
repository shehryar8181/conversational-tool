import type { FastifyReply, FastifyRequest } from 'fastify';

import { requireAuthSession } from '@project/auth';

/**
 * Attach the verified AuthIdentity to the request. Ownership always comes from here.
 */
export async function requireAuthenticated(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  const identity = await requireAuthSession(
    request.server.auth,
    request.server.appContext.database.db,
    request.headers,
  );
  request.authIdentity = identity;
}
