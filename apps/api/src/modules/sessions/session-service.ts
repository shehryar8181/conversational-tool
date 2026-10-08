import {
  listSafeAuthSessions,
  revokeAuthSessionById,
  revokeOtherAuthSessions,
  type AuthInstance,
  type AuthHeadersInput,
} from '@project/auth';
import type { AppDatabase } from '@project/db';

import type { SessionResponse } from './session-schemas.js';

export class SessionService {
  constructor(
    private readonly auth: AuthInstance,
    private readonly db: AppDatabase,
  ) {}

  async list(headers: AuthHeadersInput): Promise<SessionResponse[]> {
    const sessions = await listSafeAuthSessions(this.auth, this.db, headers);
    return sessions.map((session) => ({
      id: session.id,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      isCurrent: session.isCurrent,
    }));
  }

  async revokeById(
    headers: AuthHeadersInput,
    sessionId: string,
  ): Promise<{ revoked: true; wasCurrent: boolean }> {
    return revokeAuthSessionById(this.auth, this.db, headers, sessionId);
  }

  async revokeOthers(headers: AuthHeadersInput): Promise<{ status: boolean }> {
    return revokeOtherAuthSessions(this.auth, this.db, headers);
  }
}
