import type { AiUsageEventDraft } from '@project/ai';
import {
  AiUsageEventsRepository,
  type AiUsageAggregateResult,
  type AppDatabase,
} from '@project/db';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';

export interface UsageMeteringServiceDeps {
  readonly db: AppDatabase;
  readonly logger: Logger;
}

const MAX_RANGE_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_LIST_LIMIT = 100;

/**
 * Persists AI usage events without blocking answer generation.
 * Failures are logged safely (no prompts/content) and never rethrown to callers of record().
 */
export class UsageMeteringService {
  private readonly repo: AiUsageEventsRepository;
  private readonly logger: Logger;

  constructor(deps: UsageMeteringServiceDeps) {
    this.repo = new AiUsageEventsRepository(deps.db);
    this.logger = deps.logger;
  }

  /** Fire-and-forget recorder for createMeteredTextModelProvider. */
  createRecorder(): (event: AiUsageEventDraft) => Promise<void> {
    return async (event) => {
      await this.record(event);
    };
  }

  async record(event: AiUsageEventDraft): Promise<void> {
    if (!event.userId) {
      return;
    }
    try {
      await this.repo.insertIdempotent({
        attemptId: event.attemptId,
        correlationId: event.correlationId,
        userId: event.userId,
        deviceId: event.deviceId,
        sessionId: event.sessionId,
        feature: event.feature,
        operation: event.operation,
        provider: event.provider,
        model: event.model,
        providerRequestId: event.providerRequestId,
        outcome: event.outcome,
        measurementSource: event.usage.measurementSource,
        inputTokens: event.usage.inputTokens ?? null,
        outputTokens: event.usage.outputTokens ?? null,
        totalTokens: event.usage.totalTokens ?? null,
        cachedInputTokens: event.usage.cachedInputTokens ?? null,
        reasoningTokens: event.usage.reasoningTokens ?? null,
        startedAt: event.startedAt,
        completedAt: event.completedAt,
      });
    } catch (error) {
      this.logger.warn('ai-usage-metering-persist-failed', {
        feature: event.feature,
        operation: event.operation,
        outcome: event.outcome,
        provider: event.provider,
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }
  }

  async getAccountSummary(
    userId: string,
    options: { readonly from: Date; readonly to: Date },
  ): Promise<AiUsageAggregateResult> {
    assertValidRange(options.from, options.to);
    try {
      return await this.repo.aggregate({
        userId,
        from: options.from,
        to: options.to,
      });
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async getSystemSummary(options: {
    readonly from: Date;
    readonly to: Date;
    readonly feature?: string;
    readonly provider?: string;
  }): Promise<AiUsageAggregateResult> {
    assertValidRange(options.from, options.to);
    try {
      return await this.repo.aggregate({
        from: options.from,
        to: options.to,
        feature: options.feature,
        provider: options.provider,
      });
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async listAccountEvents(
    userId: string,
    options: {
      readonly from: Date;
      readonly to: Date;
      readonly limit?: number;
      readonly offset?: number;
    },
  ) {
    assertValidRange(options.from, options.to);
    const limit = Math.min(Math.max(options.limit ?? 20, 1), MAX_LIST_LIMIT);
    const offset = Math.max(options.offset ?? 0, 0);
    try {
      const rows = await this.repo.listForOwner(userId, {
        from: options.from,
        to: options.to,
        limit,
        offset,
      });
      return rows.map((row) => ({
        id: row.id,
        feature: row.feature,
        operation: row.operation,
        provider: row.provider,
        model: row.model,
        outcome: row.outcome,
        measurementSource: row.measurementSource,
        inputTokens: row.inputTokens,
        outputTokens: row.outputTokens,
        totalTokens: row.totalTokens,
        completedAt: row.completedAt.toISOString(),
      }));
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }
}

function assertValidRange(from: Date, to: Date): void {
  if (!(from instanceof Date) || !(to instanceof Date) || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new ApiError('VALIDATION_ERROR', 'Invalid usage time range.');
  }
  if (from.getTime() > to.getTime()) {
    throw new ApiError('VALIDATION_ERROR', 'Usage time range start must be before end.');
  }
  if (to.getTime() - from.getTime() > MAX_RANGE_MS) {
    throw new ApiError('VALIDATION_ERROR', 'Usage time range cannot exceed 90 days.');
  }
}
