import type { AuthInstance } from '../server/create-auth.js';
import { AuthError } from '../errors/auth-error.js';
import type { AuthHeadersInput } from './get-auth-session.js';
import { fromNodeHeaders } from 'better-auth/node';

function toHeaders(input: AuthHeadersInput): Headers {
  if (input instanceof Headers) {
    return input;
  }
  return fromNodeHeaders(input);
}

/**
 * Sign out the current session (framework-supported).
 */
export async function revokeCurrentAuthSession(
  auth: AuthInstance,
  headers: AuthHeadersInput,
): Promise<void> {
  await auth.api.signOut({
    headers: toHeaders(headers),
  });
}

/**
 * Revoke all sessions for the authenticated user (security events / password reset).
 * Requires a valid session context from the caller.
 */
export async function revokeAllAuthSessions(
  auth: AuthInstance,
  headers: AuthHeadersInput,
): Promise<void> {
  const result = await auth.api.revokeSessions({
    headers: toHeaders(headers),
  });
  if (!result) {
    throw new AuthError('UNAUTHENTICATED', 'Authentication is required.');
  }
}
