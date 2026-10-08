import { fromNodeHeaders } from 'better-auth/node';

import { findUserAuthStatusById, type AppDatabase } from '@project/db';

import type { AuthInstance } from '../server/create-auth.js';
import type { AuthSessionResult } from '../types/auth-context.js';
import { isAccountEligibleForAuth } from '../users/account-status-policy.js';
import { toAuthUserProjection } from '../users/auth-user-projection.js';

export type AuthHeadersInput = Headers | Record<string, string | string[] | undefined>;

function toHeaders(input: AuthHeadersInput): Headers {
  if (input instanceof Headers) {
    return input;
  }
  return fromNodeHeaders(input);
}

/**
 * Resolve the current session from request headers.
 * Returns null when missing/invalid/expired/revoked or when the account is ineligible.
 */
export async function getAuthSession(
  auth: AuthInstance,
  db: AppDatabase,
  headers: AuthHeadersInput,
): Promise<AuthSessionResult | null> {
  const session = await auth.api.getSession({
    headers: toHeaders(headers),
  });

  if (!session?.session || !session.user) {
    return null;
  }

  const account = await findUserAuthStatusById(db, session.user.id);
  if (!account || !isAccountEligibleForAuth(account)) {
    return null;
  }

  return {
    sessionId: session.session.id,
    expiresAt: new Date(session.session.expiresAt),
    user: toAuthUserProjection({
      id: account.id,
      email: account.email,
      displayName: account.displayName,
      image: account.avatarUrl,
      emailVerified: account.emailVerified,
    }),
  };
}
