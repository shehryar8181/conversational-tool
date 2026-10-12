import { and, count, desc, eq, gte, inArray, lt, type SQL } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import { adminAuditLogs, type AdminAuditLogRow } from '../schema/admin-audit-logs.js';

type DbExecutor = AppDatabase | TransactionClient;

/**
 * Controlled admin audit actions (M9 / M42 / M44).
 * Append-only application semantics — no update/delete API.
 */
export type AdminAuditAction =
  | 'admin.bootstrap.completed'
  | 'admin.access.denied'
  | 'admin.authorization.failure'
  | 'admin.role.granted'
  | 'admin.user.status.changed'
  | 'admin.user.sessions.revoked'
  | 'admin.user.device.revoked'
  | 'admin.prompt.draft.saved'
  | 'admin.prompt.version.published'
  | 'admin.prompt.version.rolled_back'
  | 'admin.prompt.default.restored'
  | 'admin.model_routing.override.published'
  | 'admin.model_routing.override.restored'
  | 'admin.support.diagnostics.viewed';

export const ADMIN_AUDIT_ACTIONS = [
  'admin.bootstrap.completed',
  'admin.access.denied',
  'admin.authorization.failure',
  'admin.role.granted',
  'admin.user.status.changed',
  'admin.user.sessions.revoked',
  'admin.user.device.revoked',
  'admin.prompt.draft.saved',
  'admin.prompt.version.published',
  'admin.prompt.version.rolled_back',
  'admin.prompt.default.restored',
  'admin.model_routing.override.published',
  'admin.model_routing.override.restored',
  'admin.support.diagnostics.viewed',
] as const satisfies readonly AdminAuditAction[];

export type AdminAuditTargetType =
  | 'admin_user'
  | 'system'
  | 'user'
  | 'prompt'
  | 'routing_policy';

export const ADMIN_AUDIT_TARGET_TYPES = [
  'admin_user',
  'system',
  'user',
  'prompt',
  'routing_policy',
] as const satisfies readonly AdminAuditTargetType[];

/** Security-relevant action subset for the focused security-events view. */
export const ADMIN_SECURITY_EVENT_ACTIONS = [
  'admin.access.denied',
  'admin.authorization.failure',
  'admin.bootstrap.completed',
  'admin.role.granted',
  'admin.user.status.changed',
  'admin.user.sessions.revoked',
  'admin.user.device.revoked',
  'admin.prompt.version.published',
  'admin.prompt.version.rolled_back',
  'admin.prompt.default.restored',
  'admin.model_routing.override.published',
  'admin.model_routing.override.restored',
] as const satisfies readonly AdminAuditAction[];

export interface CreateAdminAuditLogInput {
  action: AdminAuditAction;
  targetType: AdminAuditTargetType;
  actorUserId?: string | null;
  targetId?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
  id?: string;
}

export interface AdminAuditSearchFilters {
  readonly from?: Date;
  readonly to?: Date;
  readonly action?: AdminAuditAction;
  readonly actions?: readonly AdminAuditAction[];
  readonly actorUserId?: string;
  readonly targetType?: AdminAuditTargetType;
  readonly targetId?: string;
  readonly limit: number;
  readonly offset: number;
}

/**
 * Strip keys that look sensitive. Services must still avoid sending secrets.
 * Avoid over-matching keys like `sessionsRevoked` while dropping session identifiers.
 */
const SENSITIVE_KEY =
  /password|secret|token|cookie|authorization|database_url|redis_url|api[_-]?key|sessionid|session_id|sessiontoken|session_token|^session$/i;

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
    if (typeof value === 'string' && value.length > 256) {
      result[key] = `${value.slice(0, 256)}…`;
      continue;
    }
    result[key] = value;
  }
  return result;
}

function buildSearchConditions(filters: AdminAuditSearchFilters): SQL[] {
  const conditions: SQL[] = [];
  if (filters.from) {
    conditions.push(gte(adminAuditLogs.createdAt, filters.from));
  }
  if (filters.to) {
    conditions.push(lt(adminAuditLogs.createdAt, filters.to));
  }
  if (filters.action) {
    conditions.push(eq(adminAuditLogs.action, filters.action));
  } else if (filters.actions && filters.actions.length > 0) {
    conditions.push(inArray(adminAuditLogs.action, [...filters.actions]));
  }
  if (filters.actorUserId) {
    conditions.push(eq(adminAuditLogs.actorUserId, filters.actorUserId));
  }
  if (filters.targetType) {
    conditions.push(eq(adminAuditLogs.targetType, filters.targetType));
  }
  if (filters.targetId) {
    conditions.push(eq(adminAuditLogs.targetId, filters.targetId));
  }
  return conditions;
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

  async findById(id: string): Promise<AdminAuditLogRow | null> {
    try {
      const [row] = await this.db
        .select()
        .from(adminAuditLogs)
        .where(eq(adminAuditLogs.id, id))
        .limit(1);
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  /**
   * Bounded search. Ordering: createdAt DESC, id DESC (deterministic tie-break).
   * Interval semantics when both bounds set: half-open [from, to).
   */
  async search(filters: AdminAuditSearchFilters): Promise<{
    readonly rows: readonly AdminAuditLogRow[];
    readonly total: number;
  }> {
    const limit = Math.min(Math.max(filters.limit, 1), 100);
    const offset = Math.max(filters.offset, 0);
    const conditions = buildSearchConditions({ ...filters, limit, offset });

    try {
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [totalRow] = await this.db
        .select({ total: count() })
        .from(adminAuditLogs)
        .where(whereClause);

      const rows = await this.db
        .select()
        .from(adminAuditLogs)
        .where(whereClause)
        .orderBy(desc(adminAuditLogs.createdAt), desc(adminAuditLogs.id))
        .limit(limit)
        .offset(offset);

      return {
        rows,
        total: Number(totalRow?.total ?? 0),
      };
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async listByAction(action: AdminAuditAction, limit = 50): Promise<AdminAuditLogRow[]> {
    return this.db
      .select()
      .from(adminAuditLogs)
      .where(eq(adminAuditLogs.action, action))
      .orderBy(desc(adminAuditLogs.createdAt), desc(adminAuditLogs.id))
      .limit(limit);
  }
}
