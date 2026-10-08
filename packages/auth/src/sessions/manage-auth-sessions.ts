import { and, desc, eq, gt } from 'drizzle-orm';

import { authSessions, type AppDatabase } from '@project/db';

import { AuthError } from '../errors/auth-error.js';
import type { AuthInstance } from '../server/create-auth.js';
import { fromNodeHeaders } from 'better-auth/node';
import type { AuthHeadersInput } from './get-auth-session.js';
import { requireAuthSession } from './require-auth-session.js';

function toHeaders(input: AuthHeadersInput): Headers {
  if (input instanceof Headers) {
    return input;
  }
  return fromNodeHeaders(input);
}

export interface SafeAuthSessionProjection {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

/**
 * List the authenticated user's active sessions without exposing tokens.
 */
export async function listSafeAuthSessions(
  auth: AuthInstance,
  db: AppDatabase,
  headers: AuthHeadersInput,
): Promise<SafeAuthSessionProjection[]> {
  const identity = await requireAuthSession(auth, db, headers);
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
    .where(and(eq(authSessions.userId, identity.userId), gt(authSessions.expiresAt, now)))
    .orderBy(desc(authSessions.updatedAt));

  return rows.map((row) => ({
    id: row.id,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    expiresAt: row.expiresAt,
    ipAddress: row.ipAddress ?? null,
    userAgent: row.userAgent ?? null,
    isCurrent: row.id === identity.sessionId,
  }));
}

export interface RevokeAuthSessionByIdResult {
  revoked: true;
  wasCurrent: boolean;
}

/**
 * Revoke a session owned by the authenticated user.
 * Uses Better Auth revokeSession (token-based) after an ownership lookup.
 * Never returns session tokens.
 */
export async function revokeAuthSessionById(
  auth: AuthInstance,
  db: AppDatabase,
  headers: AuthHeadersInput,
  sessionId: string,
): Promise<RevokeAuthSessionByIdResult> {
  const identity = await requireAuthSession(auth, db, headers);
  const requestHeaders = toHeaders(headers);

  const [row] = await db
    .select({
      id: authSessions.id,
      token: authSessions.token,
      userId: authSessions.userId,
    })
    .from(authSessions)
    .where(and(eq(authSessions.id, sessionId), eq(authSessions.userId, identity.userId)))
    .limit(1);

  if (!row) {
    throw new AuthError('NOT_FOUND', 'Session not found.');
  }

  const wasCurrent = row.id === identity.sessionId;

  await auth.api.revokeSession({
    headers: requestHeaders,
    body: { token: row.token },
  });

  return { revoked: true, wasCurrent };
}

/**
 * Revoke all sessions for the user except the current one.
 */
export async function revokeOtherAuthSessions(
  auth: AuthInstance,
  db: AppDatabase,
  headers: AuthHeadersInput,
): Promise<{ status: boolean }> {
  await requireAuthSession(auth, db, headers);
  return auth.api.revokeOtherSessions({
    headers: toHeaders(headers),
  });
}

/** @internal helper retained for projection tests */
export function projectSafeSession(
  session: {
    id: string;
    createdAt: Date | string;
    updatedAt: Date | string;
    expiresAt: Date | string;
    ipAddress?: string | null;
    userAgent?: string | null;
    token?: string;
  },
  currentSessionId: string,
): SafeAuthSessionProjection {
  return {
    id: session.id,
    createdAt: toDate(session.createdAt),
    updatedAt: toDate(session.updatedAt),
    expiresAt: toDate(session.expiresAt),
    ipAddress: session.ipAddress ?? null,
    userAgent: session.userAgent ?? null,
    isCurrent: session.id === currentSessionId,
  };
}
