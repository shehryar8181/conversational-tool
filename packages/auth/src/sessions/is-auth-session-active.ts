import { and, eq, gt } from 'drizzle-orm';

import { authSessions, findUserAuthStatusById, type AppDatabase } from '@project/db';

import { isAccountEligibleForAuth } from '../users/account-status-policy.js';

export type SessionActivityCheckResult =
  | { readonly ok: true; readonly active: boolean }
  | { readonly ok: false; readonly reason: 'DEPENDENCY_UNAVAILABLE' };

/**
 * Bounded session liveness check for realtime connections.
 * Does not require request cookies — uses the persisted session row + account status.
 * Temporary database failures return DEPENDENCY_UNAVAILABLE (do not treat as revocation).
 */
export async function isAuthSessionActive(
  db: AppDatabase,
  input: { sessionId: string; userId: string; now?: Date },
): Promise<SessionActivityCheckResult> {
  try {
    const now = input.now ?? new Date();
    const [session] = await db
      .select({
        id: authSessions.id,
        userId: authSessions.userId,
      })
      .from(authSessions)
      .where(
        and(
          eq(authSessions.id, input.sessionId),
          eq(authSessions.userId, input.userId),
          gt(authSessions.expiresAt, now),
        ),
      )
      .limit(1);

    if (!session) {
      return { ok: true, active: false };
    }

    const account = await findUserAuthStatusById(db, input.userId);
    if (!account || !isAccountEligibleForAuth(account)) {
      return { ok: true, active: false };
    }

    return { ok: true, active: true };
  } catch {
    return { ok: false, reason: 'DEPENDENCY_UNAVAILABLE' };
  }
}
