import type { AiUsageEventDraft } from '@project/ai';
import {
  AiUsageEventsRepository,
  type AiUsageAggregateResult,
  type AiUsageGroupByDimension,
  type AiUsageGroupedAggregateRow,
  type AiUsageTimeBucket,
  type AiUsageTimeSeriesRow,
  type AppDatabase,
} from '@project/db';
import type { UsagePersistPayload } from '@project/queue';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';

export interface UsageMeteringServiceDeps {
  readonly db: AppDatabase;
  readonly logger: Logger;
  /**
   * Durable recovery path when the primary DB insert fails.
   * Must not invoke AI providers. Prefer BullMQ `usage.persist`.
   */
  readonly enqueuePersist?: (payload: UsagePersistPayload) => Promise<void>;
}

const MAX_RANGE_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_LIST_LIMIT = 100;

/**
 * Persists AI usage events without blocking answer generation.
 * Transient DB failures enqueue a durable retry; permanent gaps are logged
 * as `ai-usage-metering-gap` (never as zero usage).
 */
export class UsageMeteringService {
  private readonly repo: AiUsageEventsRepository;
  private readonly logger: Logger;
  private readonly enqueuePersist?: (payload: UsagePersistPayload) => Promise<void>;

  constructor(deps: UsageMeteringServiceDeps) {
    this.repo = new AiUsageEventsRepository(deps.db);
    this.logger = deps.logger;
    this.enqueuePersist = deps.enqueuePersist;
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
    const insertInput = toInsertInput(event);
    try {
      await this.repo.insertIdempotent(insertInput);
      return;
    } catch (error) {
      this.logger.warn('ai-usage-metering-persist-failed', {
        feature: event.feature,
        operation: event.operation,
        outcome: event.outcome,
        provider: event.provider,
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }

    const payload = toPersistPayload(event);
    if (this.enqueuePersist) {
      try {
        await this.enqueuePersist(payload);
        this.logger.info('ai-usage-metering-persist-enqueued', {
          feature: event.feature,
          operation: event.operation,
          provider: event.provider,
        });
        return;
      } catch (error) {
        this.logger.error('ai-usage-metering-gap', {
          feature: event.feature,
          operation: event.operation,
          outcome: event.outcome,
          provider: event.provider,
          reason: error instanceof Error ? error.name : 'unknown',
          completeness: 'uncertain',
        });
        return;
      }
    }

    this.logger.error('ai-usage-metering-gap', {
      feature: event.feature,
      operation: event.operation,
      outcome: event.outcome,
      provider: event.provider,
      reason: 'no_durable_enqueue',
      completeness: 'uncertain',
    });
  }

  /** Used by the usage.persist worker path and tests. */
  async persistFromPayload(payload: UsagePersistPayload): Promise<{ created: boolean }> {
    return this.repo.insertIdempotent({
      attemptId: payload.attemptId,
      correlationId: payload.correlationId,
      userId: payload.userId,
      deviceId: payload.deviceId,
      sessionId: payload.sessionId,
      feature: payload.feature,
      operation: payload.operation,
      promptKey: payload.promptKey ?? null,
      promptVersion: payload.promptVersion ?? null,
      routingPolicyId: payload.routingPolicyId ?? null,
      routingRevision: payload.routingRevision ?? null,
      provider: payload.provider,
      model: payload.model,
      providerRequestId: payload.providerRequestId,
      outcome: payload.outcome,
      measurementSource: payload.measurementSource,
      inputTokens: payload.inputTokens ?? null,
      outputTokens: payload.outputTokens ?? null,
      totalTokens: payload.totalTokens ?? null,
      cachedInputTokens: payload.cachedInputTokens ?? null,
      reasoningTokens: payload.reasoningTokens ?? null,
      audioDurationMs: payload.audioDurationMs ?? null,
      startedAt: new Date(payload.startedAt),
      completedAt: new Date(payload.completedAt),
    });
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
    readonly model?: string;
    readonly outcome?: string;
  }): Promise<AiUsageAggregateResult> {
    assertValidRange(options.from, options.to);
    try {
      return await this.repo.aggregate({
        from: options.from,
        to: options.to,
        feature: options.feature,
        provider: options.provider,
        model: options.model,
        outcome: options.outcome,
      });
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  /**
   * M43 — system analytics summary with half-open [from, to) and optional latency.
   * Latency is mean(completedAt - startedAt) for attempts with valid timestamps only.
   */
  async getAnalyticsSummary(options: {
    readonly from: Date;
    readonly to: Date;
    readonly feature?: string;
    readonly provider?: string;
    readonly model?: string;
    readonly outcome?: string;
    readonly userId?: string;
  }): Promise<AiUsageAggregateResult & { readonly avgLatencyMs: number | null }> {
    assertValidRange(options.from, options.to);
    try {
      return await this.repo.aggregateWithLatency({
        from: options.from,
        to: options.to,
        feature: options.feature,
        provider: options.provider,
        model: options.model,
        outcome: options.outcome,
        userId: options.userId,
      });
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async getAnalyticsBreakdown(options: {
    readonly from: Date;
    readonly to: Date;
    readonly groupBy: AiUsageGroupByDimension;
    readonly feature?: string;
    readonly provider?: string;
    readonly model?: string;
    readonly outcome?: string;
    readonly userId?: string;
    readonly limit?: number;
  }): Promise<readonly AiUsageGroupedAggregateRow[]> {
    assertValidRange(options.from, options.to);
    try {
      return await this.repo.aggregateGrouped(
        {
          from: options.from,
          to: options.to,
          feature: options.feature,
          provider: options.provider,
          model: options.model,
          outcome: options.outcome,
          userId: options.userId,
        },
        options.groupBy,
        options.limit ?? 50,
      );
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async getAnalyticsTimeSeries(options: {
    readonly from: Date;
    readonly to: Date;
    readonly bucket: AiUsageTimeBucket;
    readonly feature?: string;
    readonly provider?: string;
    readonly model?: string;
    readonly outcome?: string;
    readonly userId?: string;
  }): Promise<readonly AiUsageTimeSeriesRow[]> {
    assertValidRange(options.from, options.to);
    try {
      return await this.repo.aggregateTimeSeries(
        {
          from: options.from,
          to: options.to,
          feature: options.feature,
          provider: options.provider,
          model: options.model,
          outcome: options.outcome,
          userId: options.userId,
        },
        options.bucket,
      );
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
        audioDurationMs: row.audioDurationMs,
        completedAt: row.completedAt.toISOString(),
      }));
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }
}

function toInsertInput(event: AiUsageEventDraft) {
  return {
    attemptId: event.attemptId,
    correlationId: event.correlationId,
    userId: event.userId,
    deviceId: event.deviceId,
    sessionId: event.sessionId,
    feature: event.feature,
    operation: event.operation,
    promptKey: event.promptKey ?? null,
    promptVersion: event.promptVersion ?? null,
    routingPolicyId: event.routingPolicyId ?? null,
    routingRevision: event.routingRevision ?? null,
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
    audioDurationMs: event.usage.audioDurationMs ?? null,
    startedAt: event.startedAt,
    completedAt: event.completedAt,
  };
}

export function toPersistPayload(event: AiUsageEventDraft): UsagePersistPayload {
  return {
    attemptId: event.attemptId,
    correlationId: event.correlationId,
    userId: event.userId,
    deviceId: event.deviceId ?? null,
    sessionId: event.sessionId ?? null,
    feature: event.feature,
    operation: event.operation,
    promptKey: event.promptKey ?? null,
    promptVersion: event.promptVersion ?? null,
    routingPolicyId: event.routingPolicyId ?? null,
    routingRevision: event.routingRevision ?? null,
    provider: event.provider,
    model: event.model,
    providerRequestId: event.providerRequestId ?? null,
    outcome: event.outcome,
    measurementSource: event.usage.measurementSource,
    inputTokens: event.usage.inputTokens ?? null,
    outputTokens: event.usage.outputTokens ?? null,
    totalTokens: event.usage.totalTokens ?? null,
    cachedInputTokens: event.usage.cachedInputTokens ?? null,
    reasoningTokens: event.usage.reasoningTokens ?? null,
    audioDurationMs: event.usage.audioDurationMs ?? null,
    startedAt: event.startedAt.toISOString(),
    completedAt: event.completedAt.toISOString(),
  };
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
