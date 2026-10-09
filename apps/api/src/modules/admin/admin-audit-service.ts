import {
  AdminAuditRepository,
  type AdminAuditAction,
  type AdminAuditTargetType,
  type AppDatabase,
  type CreateAdminAuditLogInput,
} from '@project/db';

/**
 * Server-side admin audit writer.
 * Privileged mutations that share a transaction with their audit (e.g. bootstrap)
 * must commit atomically — callers use repositories inside withTransaction.
 *
 * Non-durability policy for access denials: best-effort write; failures are logged
 * by the caller and must not recurse or claim a durable event was persisted.
 */
export class AdminAuditService {
  constructor(private readonly db: AppDatabase) {}

  async record(input: CreateAdminAuditLogInput) {
    const repo = new AdminAuditRepository(this.db);
    return repo.insert(input);
  }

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
        ...input.metadata,
      },
    });
  }
}

export type { AdminAuditAction, AdminAuditTargetType };
