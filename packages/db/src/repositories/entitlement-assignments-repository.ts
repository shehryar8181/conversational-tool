import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import {
  entitlementAssignments,
  type EntitlementAssignmentRow,
} from '../schema/entitlement-assignments.js';

type DbExecutor = AppDatabase | TransactionClient;

export class EntitlementAssignmentsRepository {
  constructor(private readonly db: DbExecutor) {}

  async findEffectiveForUser(
    userId: string,
    at: Date = utcNow(),
  ): Promise<EntitlementAssignmentRow | null> {
    try {
      const [row] = await this.db
        .select()
        .from(entitlementAssignments)
        .where(
          and(
            eq(entitlementAssignments.userId, userId),
            lte(entitlementAssignments.effectiveFrom, at),
            or(
              isNull(entitlementAssignments.effectiveTo),
              gt(entitlementAssignments.effectiveTo, at),
            ),
          ),
        )
        .limit(1);
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async upsertAssignment(input: {
    readonly userId: string;
    readonly policyKey: string;
    readonly source?: string;
    readonly effectiveFrom?: Date;
    readonly effectiveTo?: Date | null;
  }): Promise<EntitlementAssignmentRow> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .insert(entitlementAssignments)
        .values({
          id: createId(),
          userId: input.userId,
          policyKey: input.policyKey.slice(0, 64),
          source: (input.source ?? 'system').slice(0, 64),
          effectiveFrom: input.effectiveFrom ?? now,
          effectiveTo: input.effectiveTo ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: entitlementAssignments.userId,
          set: {
            policyKey: input.policyKey.slice(0, 64),
            source: (input.source ?? 'system').slice(0, 64),
            effectiveFrom: input.effectiveFrom ?? now,
            effectiveTo: input.effectiveTo ?? null,
            updatedAt: now,
          },
        })
        .returning();
      if (!row) {
        throw mapDatabaseError(new Error('Failed to upsert entitlement assignment.'));
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}

/** Stable 64-bit advisory lock key derived from userId for quota admission. */
export function advisoryLockKeyForUser(userId: string): number {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  }
  // Keep within signed 32-bit positive range for pg_advisory_xact_lock(int).
  return Math.abs(hash) || 1;
}

export async function acquireUserQuotaLock(db: DbExecutor, userId: string): Promise<void> {
  const key = advisoryLockKeyForUser(userId);
  await db.execute(sql`SELECT pg_advisory_xact_lock(${key})`);
}

/** Stable advisory lock key for Paddle webhook event serialization (Phase 6). */
export function advisoryLockKeyForPaddleEventId(eventId: string): number {
  let hash = 0;
  for (let i = 0; i < eventId.length; i += 1) {
    hash = (hash * 31 + eventId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

/**
 * Serialize webhook processing for one provider event id within a transaction.
 * Prevents concurrent duplicate deliveries from applying subscription mutations twice
 * before the paddle_event_id unique row is inserted.
 */
export async function acquirePaddleWebhookEventLock(
  db: DbExecutor,
  paddleEventId: string,
): Promise<void> {
  const key = advisoryLockKeyForPaddleEventId(paddleEventId);
  await db.execute(sql`SELECT pg_advisory_xact_lock(${key})`);
}
