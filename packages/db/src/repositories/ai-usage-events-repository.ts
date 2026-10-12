import { and, eq, gte, lte, sql, type SQL } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import { aiUsageEvents, type AiUsageEventRow } from '../schema/ai-usage-events.js';

type DbExecutor = AppDatabase | TransactionClient;

export interface InsertAiUsageEventInput {
  readonly attemptId: string;
  readonly correlationId: string;
  readonly userId: string;
  readonly deviceId?: string | null;
  readonly sessionId?: string | null;
  readonly feature: string;
  readonly operation: string;
  readonly promptKey?: string | null;
  readonly promptVersion?: string | null;
  readonly routingPolicyId?: string | null;
  readonly routingRevision?: number | null;
  readonly provider: string;
  readonly model: string;
  readonly providerRequestId?: string | null;
  readonly outcome: string;
  readonly measurementSource: string;
  readonly inputTokens?: number | null;
  readonly outputTokens?: number | null;
  readonly totalTokens?: number | null;
  readonly cachedInputTokens?: number | null;
  readonly reasoningTokens?: number | null;
  readonly audioDurationMs?: number | null;
  readonly startedAt: Date;
  readonly completedAt: Date;
}

export interface AiUsageAggregateFilters {
  readonly userId?: string;
  readonly from: Date;
  readonly to: Date;
  readonly feature?: string;
  readonly provider?: string;
  readonly model?: string;
  readonly outcome?: string;
}

export interface AiUsageAggregateResult {
  readonly eventCount: number;
  readonly succeededCount: number;
  readonly failedCount: number;
  readonly cancelledCount: number;
  readonly incompleteCount: number;
  readonly eventsWithUsageCount: number;
  readonly eventsWithoutUsageCount: number;
  readonly inputTokensSum: number | null;
  readonly outputTokensSum: number | null;
  readonly totalTokensSum: number | null;
}

export class AiUsageEventsRepository {
  constructor(private readonly db: DbExecutor) {}

  /**
   * Idempotent insert by attemptId. Returns existing row if duplicate.
   */
  async insertIdempotent(input: InsertAiUsageEventInput): Promise<{
    readonly row: AiUsageEventRow;
    readonly created: boolean;
  }> {
    const now = utcNow();
    try {
      const [inserted] = await this.db
        .insert(aiUsageEvents)
        .values({
          id: createId(),
          attemptId: input.attemptId,
          correlationId: input.correlationId.slice(0, 128),
          userId: input.userId,
          deviceId: input.deviceId ?? null,
          sessionId: input.sessionId ?? null,
          feature: input.feature.slice(0, 64),
          operation: input.operation.slice(0, 64),
          promptKey: input.promptKey?.slice(0, 96) ?? null,
          promptVersion: input.promptVersion?.slice(0, 32) ?? null,
          routingPolicyId: input.routingPolicyId?.slice(0, 96) ?? null,
          routingRevision: input.routingRevision ?? null,
          provider: input.provider.slice(0, 64),
          model: input.model.slice(0, 128),
          providerRequestId: input.providerRequestId?.slice(0, 191) ?? null,
          outcome: input.outcome.slice(0, 32),
          measurementSource: input.measurementSource.slice(0, 32),
          inputTokens: input.inputTokens ?? null,
          outputTokens: input.outputTokens ?? null,
          totalTokens: input.totalTokens ?? null,
          cachedInputTokens: input.cachedInputTokens ?? null,
          reasoningTokens: input.reasoningTokens ?? null,
          audioDurationMs: input.audioDurationMs ?? null,
          startedAt: input.startedAt,
          completedAt: input.completedAt,
          createdAt: now,
        })
        .onConflictDoNothing({ target: aiUsageEvents.attemptId })
        .returning();

      if (inserted) {
        return { row: inserted, created: true };
      }

      const [existing] = await this.db
        .select()
        .from(aiUsageEvents)
        .where(eq(aiUsageEvents.attemptId, input.attemptId))
        .limit(1);
      if (!existing) {
        throw new DatabaseError('UNKNOWN', 'Failed to persist AI usage event.');
      }
      return { row: existing, created: false };
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async aggregate(filters: AiUsageAggregateFilters): Promise<AiUsageAggregateResult> {
    const conditions: SQL[] = [
      gte(aiUsageEvents.completedAt, filters.from),
      lte(aiUsageEvents.completedAt, filters.to),
    ];
    if (filters.userId) {
      conditions.push(eq(aiUsageEvents.userId, filters.userId));
    }
    if (filters.feature) {
      conditions.push(eq(aiUsageEvents.feature, filters.feature));
    }
    if (filters.provider) {
      conditions.push(eq(aiUsageEvents.provider, filters.provider));
    }
    if (filters.model) {
      conditions.push(eq(aiUsageEvents.model, filters.model));
    }
    if (filters.outcome) {
      conditions.push(eq(aiUsageEvents.outcome, filters.outcome));
    }

    try {
      const [row] = await this.db
        .select({
          eventCount: sql<number>`count(*)::int`,
          succeededCount: sql<number>`count(*) filter (where ${aiUsageEvents.outcome} = 'succeeded')::int`,
          failedCount: sql<number>`count(*) filter (where ${aiUsageEvents.outcome} = 'failed')::int`,
          cancelledCount: sql<number>`count(*) filter (where ${aiUsageEvents.outcome} = 'cancelled')::int`,
          incompleteCount: sql<number>`count(*) filter (where ${aiUsageEvents.outcome} = 'incomplete')::int`,
          eventsWithUsageCount: sql<number>`count(*) filter (where ${aiUsageEvents.measurementSource} = 'provider_reported')::int`,
          eventsWithoutUsageCount: sql<number>`count(*) filter (where ${aiUsageEvents.measurementSource} = 'unavailable')::int`,
          inputTokensSum: sql<number | null>`sum(${aiUsageEvents.inputTokens})`,
          outputTokensSum: sql<number | null>`sum(${aiUsageEvents.outputTokens})`,
          totalTokensSum: sql<number | null>`sum(${aiUsageEvents.totalTokens})`,
        })
        .from(aiUsageEvents)
        .where(and(...conditions));

      return {
        eventCount: Number(row?.eventCount ?? 0),
        succeededCount: Number(row?.succeededCount ?? 0),
        failedCount: Number(row?.failedCount ?? 0),
        cancelledCount: Number(row?.cancelledCount ?? 0),
        incompleteCount: Number(row?.incompleteCount ?? 0),
        eventsWithUsageCount: Number(row?.eventsWithUsageCount ?? 0),
        eventsWithoutUsageCount: Number(row?.eventsWithoutUsageCount ?? 0),
        inputTokensSum:
          row?.inputTokensSum === null || row?.inputTokensSum === undefined
            ? null
            : Number(row.inputTokensSum),
        outputTokensSum:
          row?.outputTokensSum === null || row?.outputTokensSum === undefined
            ? null
            : Number(row.outputTokensSum),
        totalTokensSum:
          row?.totalTokensSum === null || row?.totalTokensSum === undefined
            ? null
            : Number(row.totalTokensSum),
      };
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async listForOwner(
    userId: string,
    options: { readonly from: Date; readonly to: Date; readonly limit: number; readonly offset: number },
  ): Promise<readonly AiUsageEventRow[]> {
    try {
      return await this.db
        .select()
        .from(aiUsageEvents)
        .where(
          and(
            eq(aiUsageEvents.userId, userId),
            gte(aiUsageEvents.completedAt, options.from),
            lte(aiUsageEvents.completedAt, options.to),
          ),
        )
        .orderBy(sql`${aiUsageEvents.completedAt} desc`)
        .limit(options.limit)
        .offset(options.offset);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}
