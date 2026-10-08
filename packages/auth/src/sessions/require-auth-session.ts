import type { AppDatabase } from '@project/db';

import { AuthError } from '../errors/auth-error.js';
import type { AuthInstance } from '../server/create-auth.js';
import type { AuthIdentity } from '../users/auth-user-projection.js';
import { getAuthSession, type AuthHeadersInput } from './get-auth-session.js';

/**
 * Require a valid authenticated session for protected API routes.
 */
export async function requireAuthSession(
  auth: AuthInstance,
  db: AppDatabase,
  headers: AuthHeadersInput,
): Promise<AuthIdentity> {
  const session = await getAuthSession(auth, db, headers);
  if (!session) {
    throw new AuthError('UNAUTHENTICATED', 'Authentication is required.');
  }

  return {
    userId: session.user.id,
    email: session.user.email,
    displayName: session.user.displayName,
    emailVerified: session.user.emailVerified,
    sessionId: session.sessionId,
  };
}
