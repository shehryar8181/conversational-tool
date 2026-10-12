import { eq } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import { adminAuditLogs, type AdminAuditLogRow } from '../schema/admin-audit-logs.js';

type DbExecutor = AppDatabase | TransactionClient;

/** Implemented admin audit actions (M9 + M42). */
export type AdminAuditAction =
  | 'admin.bootstrap.completed'
  | 'admin.access.denied'
  | 'admin.authorization.failure'
  | 'admin.role.granted'
  | 'admin.user.status.changed'
  | 'admin.user.sessions.revoked'
  | 'admin.user.device.revoked';

export type AdminAuditTargetType = 'admin_user' | 'system' | 'user';

export interface CreateAdminAuditLogInput {
  action: AdminAuditAction;
  targetType: AdminAuditTargetType;
  actorUserId?: string | null;
  targetId?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
  id?: string;
}

const SENSITIVE_KEY =
  /password|secret|token|cookie|authorization|database_url|redis_url|api[_-]?key|session/i;

/**
 * Strip keys that look sensitive. Bootstrap and services must still avoid sending secrets.
 */
export function sanitizeAdminAuditMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!metadata) {
    return {};
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_KEY.test(key)) {
      continue;
    }
    if (typeof value === 'string' && SENSITIVE_KEY.test(value)) {
      continue;
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      result[key] = sanitizeAdminAuditMetadata(value as Record<string, unknown>);
      continue;
    }
    result[key] = value;
  }
  return result;
}

export class AdminAuditRepository {
  constructor(private readonly db: DbExecutor) {}

  async insert(input: CreateAdminAuditLogInput): Promise<AdminAuditLogRow> {
    try {
      const [row] = await this.db
        .insert(adminAuditLogs)
        .values({
          id: input.id ?? createId(),
          actorUserId: input.actorUserId ?? null,
          action: input.action,
          targetType: input.targetType,
          targetId: input.targetId ?? null,
          requestId: input.requestId ?? null,
          metadata: sanitizeAdminAuditMetadata(input.metadata),
          createdAt: utcNow(),
        })
        .returning();

      if (!row) {
        throw new DatabaseError('UNKNOWN', 'Failed to write admin audit log.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async listByAction(action: AdminAuditAction, limit = 50): Promise<AdminAuditLogRow[]> {
    return this.db
      .select()
      .from(adminAuditLogs)
      .where(eq(adminAuditLogs.action, action))
      .limit(limit);
  }
}
