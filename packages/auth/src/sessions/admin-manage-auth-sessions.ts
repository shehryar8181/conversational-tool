import { and, desc, eq, gt } from 'drizzle-orm';

import { authSessions, type AppDatabase } from '@project/db';

import { AuthError } from '../errors/auth-error.js';
import type { SafeAuthSessionProjection } from './manage-auth-sessions.js';

/**
 * List active sessions for a target user (admin). Never exposes tokens.
 */
export async function listSafeAuthSessionsForUser(
  db: AppDatabase,
  userId: string,
): Promise<readonly SafeAuthSessionProjection[]> {
  const now = new Date();
  const rows = await db
    .select({
      id: authSessions.id,
      createdAt: authSessions.createdAt,
      updatedAt: authSessions.updatedAt,
      expiresAt: authSessions.expiresAt,
      ipAddress: authSessions.ipAddress,
      userAgent: authSessions.userAgent,
    })
    .from(authSessions)
    .where(and(eq(authSessions.userId, userId), gt(authSessions.expiresAt, now)))
    .orderBy(desc(authSessions.updatedAt));

  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    expiresAt: row.expiresAt,
    ipAddress: row.ipAddress ?? null,
    userAgent: row.userAgent ?? null,
    isCurrent: false,
  }));
}

/**
 * Revoke one session belonging to the target user by deleting the persisted row.
 * Aligns with isAuthSessionActive / subsequent auth.api.getSession DB lookups.
 * Never returns tokens.
 */
export async function revokeAuthSessionForUserById(
  db: AppDatabase,
  userId: string,
  sessionId: string,
): Promise<{ readonly revoked: true }> {
  const deleted = await db
    .delete(authSessions)
    .where(and(eq(authSessions.id, sessionId), eq(authSessions.userId, userId)))
    .returning({ id: authSessions.id });

  if (deleted.length === 0) {
    throw new AuthError('NOT_FOUND', 'Session not found.');
  }
  return { revoked: true };
}

/**
 * Revoke all sessions for a target user. Idempotent when none remain.
 */
export async function revokeAllAuthSessionsForUser(
  db: AppDatabase,
  userId: string,
): Promise<{ readonly revokedCount: number }> {
  const deleted = await db
    .delete(authSessions)
    .where(eq(authSessions.userId, userId))
    .returning({ id: authSessions.id });
  return { revokedCount: deleted.length };
}
