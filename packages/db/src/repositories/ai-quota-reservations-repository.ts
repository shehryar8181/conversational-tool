import { and, eq, gte, lt, ne, or, sql } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import {
  aiQuotaReservations,
  type AiQuotaReservationRow,
} from '../schema/ai-quota-reservations.js';

type DbExecutor = AppDatabase | TransactionClient;

export type QuotaReservationStatus =
  | 'reserved'
  | 'in_flight'
  | 'finalized'
  | 'released'
  | 'uncertain';

const ACTIVE_STATUSES = ['reserved', 'in_flight', 'uncertain'] as const;

export interface InsertQuotaReservationInput {
  readonly attemptId: string;
  readonly userId: string;
  readonly policyKey: string;
  readonly feature: string;
  readonly operation: string;
  readonly windowStart: Date;
  readonly windowEnd: Date;
  readonly reservedRequests: number;
  readonly reservedOutputTokens?: number | null;
  readonly expiresAt: Date;
  readonly status?: QuotaReservationStatus;
}

export class AiQuotaReservationsRepository {
  constructor(private readonly db: DbExecutor) {}

  async findByAttemptId(attemptId: string): Promise<AiQuotaReservationRow | null> {
    try {
      const [row] = await this.db
        .select()
        .from(aiQuotaReservations)
        .where(eq(aiQuotaReservations.attemptId, attemptId))
        .limit(1);
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async insertIdempotent(input: InsertQuotaReservationInput): Promise<{
    readonly row: AiQuotaReservationRow;
    readonly created: boolean;
  }> {
    const now = utcNow();
    try {
      const [inserted] = await this.db
        .insert(aiQuotaReservations)
        .values({
          id: createId(),
          attemptId: input.attemptId,
          userId: input.userId,
          policyKey: input.policyKey.slice(0, 64),
          feature: input.feature.slice(0, 64),
          operation: input.operation.slice(0, 64),
          status: input.status ?? 'in_flight',
          windowStart: input.windowStart,
          windowEnd: input.windowEnd,
          reservedRequests: input.reservedRequests,
          reservedOutputTokens: input.reservedOutputTokens ?? null,
          createdAt: now,
          updatedAt: now,
          expiresAt: input.expiresAt,
        })
        .onConflictDoNothing({ target: aiQuotaReservations.attemptId })
        .returning();

      if (inserted) {
        return { row: inserted, created: true };
      }
      const existing = await this.findByAttemptId(input.attemptId);
      if (!existing) {
        throw new DatabaseError('UNKNOWN', 'Failed to persist quota reservation.');
      }
      return { row: existing, created: false };
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  /**
   * Count active reservations + finalized request units that consume request_attempts quota.
   * Unknown/uncertain reservations count as full reserved request units (conservative).
   */
  async sumRequestAttemptsInWindow(options: {
    readonly userId: string;
    readonly windowStart: Date;
    readonly windowEnd: Date;
    readonly feature?: string;
  }): Promise<number> {
    try {
      const conditions = [
        eq(aiQuotaReservations.userId, options.userId),
        gte(aiQuotaReservations.windowStart, options.windowStart),
        lt(aiQuotaReservations.windowStart, options.windowEnd),
        ne(aiQuotaReservations.status, 'released'),
      ];
      if (options.feature) {
        conditions.push(eq(aiQuotaReservations.feature, options.feature));
      }

      const [row] = await this.db
        .select({
          total: sql<number>`coalesce(sum(
            case
              when ${aiQuotaReservations.status} = 'finalized'
                then coalesce(${aiQuotaReservations.finalizedRequests}, ${aiQuotaReservations.reservedRequests})
              else ${aiQuotaReservations.reservedRequests}
            end
          ), 0)::int`,
        })
        .from(aiQuotaReservations)
        .where(and(...conditions));

      return Number(row?.total ?? 0);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async sumOutputTokensInWindow(options: {
    readonly userId: string;
    readonly windowStart: Date;
    readonly windowEnd: Date;
    readonly feature?: string;
  }): Promise<number> {
    try {
      const conditions = [
        eq(aiQuotaReservations.userId, options.userId),
        gte(aiQuotaReservations.windowStart, options.windowStart),
        lt(aiQuotaReservations.windowStart, options.windowEnd),
        ne(aiQuotaReservations.status, 'released'),
      ];
      if (options.feature) {
        conditions.push(eq(aiQuotaReservations.feature, options.feature));
      }

      const [row] = await this.db
        .select({
          total: sql<number>`coalesce(sum(
            case
              when ${aiQuotaReservations.status} = 'finalized'
                then coalesce(${aiQuotaReservations.finalizedOutputTokens}, ${aiQuotaReservations.reservedOutputTokens}, 0)
              else coalesce(${aiQuotaReservations.reservedOutputTokens}, 0)
            end
          ), 0)::int`,
        })
        .from(aiQuotaReservations)
        .where(and(...conditions));

      return Number(row?.total ?? 0);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async finalize(input: {
    readonly attemptId: string;
    readonly outcome: string;
    readonly measurementSource: string;
    readonly finalizedRequests: number;
    readonly finalizedInputTokens?: number | null;
    readonly finalizedOutputTokens?: number | null;
    readonly finalizedTotalTokens?: number | null;
  }): Promise<AiQuotaReservationRow | null> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(aiQuotaReservations)
        .set({
          status: 'finalized',
          outcome: input.outcome.slice(0, 32),
          measurementSource: input.measurementSource.slice(0, 32),
          finalizedRequests: input.finalizedRequests,
          finalizedInputTokens: input.finalizedInputTokens ?? null,
          finalizedOutputTokens: input.finalizedOutputTokens ?? null,
          finalizedTotalTokens: input.finalizedTotalTokens ?? null,
          finalizedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(aiQuotaReservations.attemptId, input.attemptId),
            or(
              eq(aiQuotaReservations.status, 'reserved'),
              eq(aiQuotaReservations.status, 'in_flight'),
              eq(aiQuotaReservations.status, 'uncertain'),
            ),
          ),
        )
        .returning();
      return row ?? (await this.findByAttemptId(input.attemptId));
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async markUncertain(attemptId: string): Promise<AiQuotaReservationRow | null> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(aiQuotaReservations)
        .set({
          status: 'uncertain',
          updatedAt: now,
        })
        .where(
          and(
            eq(aiQuotaReservations.attemptId, attemptId),
            or(
              eq(aiQuotaReservations.status, 'reserved'),
              eq(aiQuotaReservations.status, 'in_flight'),
            ),
          ),
        )
        .returning();
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async releaseBeforeSubmit(attemptId: string): Promise<AiQuotaReservationRow | null> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(aiQuotaReservations)
        .set({
          status: 'released',
          updatedAt: now,
          finalizedAt: now,
          finalizedRequests: 0,
        })
        .where(
          and(
            eq(aiQuotaReservations.attemptId, attemptId),
            eq(aiQuotaReservations.status, 'reserved'),
          ),
        )
        .returning();
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}

export { ACTIVE_STATUSES };
