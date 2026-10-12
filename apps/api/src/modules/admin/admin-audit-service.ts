import {
  AdminAuditRepository,
  ADMIN_SECURITY_EVENT_ACTIONS,
  type AdminAuditAction,
  type AdminAuditSearchFilters,
  type AdminAuditTargetType,
  type AppDatabase,
  type CreateAdminAuditLogInput,
} from '@project/db';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';

/**
 * Server-side admin audit writer and query service (M9 / M44).
 *
 * Persistence guarantees:
 * - Privileged mutations that share a transaction with their audit (e.g. bootstrap)
 *   commit atomically via repository callers using withTransaction.
 * - Most M42/M40/M41 mutations record audit after the successful mutation in the
 *   same request; a failed audit insert surfaces as an error and must not be
 *   presented as a durable audited success by callers.
 * - Access-denial audit writes are best-effort; failures are logged by the caller
 *   and must not recurse or claim a durable event was persisted.
 *
 * Integrity: application-level append-only (no update/delete APIs). This does not
 * claim cryptographic tamper-evidence against privileged database operators.
 */
export class AdminAuditService {
  private readonly repo: AdminAuditRepository;

  constructor(db: AppDatabase) {
    this.repo = new AdminAuditRepository(db);
  }

  async record(input: CreateAdminAuditLogInput) {
    try {
      return await this.repo.insert(input);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  /**
   * Best-effort denial logging. Callers must catch and log without claiming durability.
   */
  async recordAccessDenied(input: {
    actorUserId?: string | null;
    requestId?: string | null;
    reason: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.record({
      action: 'admin.access.denied',
      targetType: 'system',
      actorUserId: input.actorUserId ?? null,
      requestId: input.requestId ?? null,
      metadata: {
        reason: input.reason,
        outcome: 'denied',
        ...input.metadata,
      },
    });
  }

  async recordAuthorizationFailure(input: {
    actorUserId?: string | null;
    requestId?: string | null;
    reason: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.record({
      action: 'admin.authorization.failure',
      targetType: 'system',
      actorUserId: input.actorUserId ?? null,
      requestId: input.requestId ?? null,
      metadata: {
        reason: input.reason,
        outcome: 'denied',
        ...input.metadata,
      },
    });
  }

  async getById(id: string) {
    try {
      const row = await this.repo.findById(id);
      if (!row) {
        throw new ApiError('NOT_FOUND', 'Audit event not found.');
      }
      return serializeAuditEvent(row);
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async search(filters: AdminAuditSearchFilters) {
    try {
      const result = await this.repo.search(filters);
      return {
        events: result.rows.map(serializeAuditEvent),
        total: result.total,
        limit: Math.min(Math.max(filters.limit, 1), 100),
        offset: Math.max(filters.offset, 0),
      };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async searchSecurityEvents(
    filters: Omit<AdminAuditSearchFilters, 'action' | 'actions'> & {
      readonly action?: AdminAuditAction;
    },
  ) {
    return this.search({
      ...filters,
      action: filters.action,
      actions: filters.action ? undefined : ADMIN_SECURITY_EVENT_ACTIONS,
    });
  }
}

function serializeAuditEvent(row: {
  id: string;
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  requestId: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}) {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    actorUserId: row.actorUserId,
    actorType: row.actorUserId ? ('administrator' as const) : ('system' as const),
    action: row.action,
    targetType: row.targetType,
    targetId: row.targetId,
    requestId: row.requestId,
    metadata: row.metadata ?? {},
    outcome:
      typeof row.metadata?.outcome === 'string'
        ? row.metadata.outcome
        : row.action.endsWith('.denied') || row.action.endsWith('.failure')
          ? 'denied'
          : 'succeeded',
  };
}

export type { AdminAuditAction, AdminAuditTargetType };
