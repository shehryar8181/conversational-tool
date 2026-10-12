import type { FastifyInstance } from 'fastify';
import type { AiUsageAggregateResult } from '@project/db';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import {
  requireAdminPermission,
  requireAdminPrincipal,
} from '../admin/require-admin.js';
import { createUsageMeteringService } from './create-usage-metering.js';
import {
  adminUsageAnalyticsQuerySchema,
  resolveAnalyticsRange,
} from './usage-analytics-schemas.js';
import { resolveUsageRange, usageTimeRangeQuerySchema } from './usage-schemas.js';

function serializeUsageSummary(
  summary: AiUsageAggregateResult & { readonly avgLatencyMs?: number | null },
) {
  return {
    /** Distinct provider attempts (one M37 row / attemptId). */
    attemptCount: summary.eventCount,
    succeededCount: summary.succeededCount,
    failedCount: summary.failedCount,
    cancelledCount: summary.cancelledCount,
    incompleteCount: summary.incompleteCount,
    /**
     * Attempts with measurementSource = provider_reported.
     * Denominator for completeness: attemptCount.
     */
    eventsWithProviderReportedUsage: summary.eventsWithUsageCount,
    /** Attempts with measurementSource = unavailable (token quantities unknown). */
    eventsWithoutUsageMetadata: summary.eventsWithoutUsageCount,
    /**
     * Sum of non-null inputTokens only. Unavailable measurements are excluded,
     * not coerced to zero.
     */
    inputTokensSum: summary.inputTokensSum,
    outputTokensSum: summary.outputTokensSum,
    totalTokensSum: summary.totalTokensSum,
    /**
     * Mean(completedAt - startedAt) in ms for attempts with valid timestamps.
     * Null when no attempt has usable latency.
     */
    avgLatencyMs: summary.avgLatencyMs ?? null,
    note:
      summary.eventsWithoutUsageCount > 0
        ? 'Some attempts have unavailable token quantities and are excluded from token sums.'
        : undefined,
  };
}

export async function registerUsageRoutes(app: FastifyInstance): Promise<void> {
  const service = createUsageMeteringService({
    db: app.appContext.database.db,
    logger: app.appContext.logger,
    queueService: app.appContext.queueService,
  });

  app.get(
    '/me/usage/summary',
    {
      schema: {
        tags: ['usage'],
        summary: 'Get authenticated account AI usage summary',
        description:
          'Aggregates persisted M37 usage events for the signed-in account. Missing usage is not treated as zero.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const query = parseRequest(usageTimeRangeQuerySchema, request.query);
      const range = resolveUsageRange(query);
      const summary = await service.getAccountSummary(identity.userId, range);
      return {
        data: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          summary: {
            eventCount: summary.eventCount,
            succeededCount: summary.succeededCount,
            failedCount: summary.failedCount,
            cancelledCount: summary.cancelledCount,
            incompleteCount: summary.incompleteCount,
            eventsWithProviderReportedUsage: summary.eventsWithUsageCount,
            eventsWithoutUsageMetadata: summary.eventsWithoutUsageCount,
            inputTokensSum: summary.inputTokensSum,
            outputTokensSum: summary.outputTokensSum,
            totalTokensSum: summary.totalTokensSum,
            note:
              summary.eventsWithoutUsageCount > 0
                ? 'Some events have unavailable token quantities and are excluded from token sums.'
                : undefined,
          },
        },
      };
    },
  );

  app.get(
    '/me/usage/events',
    {
      schema: {
        tags: ['usage'],
        summary: 'List recent AI usage events for the signed-in account',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const query = parseRequest(usageTimeRangeQuerySchema, request.query);
      const range = resolveUsageRange(query);
      const events = await service.listAccountEvents(identity.userId, {
        ...range,
        limit: query.limit,
        offset: query.offset,
      });
      return { data: { from: range.from.toISOString(), to: range.to.toISOString(), events } };
    },
  );
}

export async function registerAdminUsageRoutes(app: FastifyInstance): Promise<void> {
  const service = createUsageMeteringService({
    db: app.appContext.database.db,
    logger: app.appContext.logger,
    queueService: app.appContext.queueService,
  });

  app.get(
    '/admin/usage/summary',
    {
      schema: {
        tags: ['admin-usage'],
        summary: 'System-wide AI usage aggregate (admin)',
        description:
          'M43 analytics overview. Counts distinct M37 provider attempts in a half-open UTC interval. Missing token measurements are not treated as zero.',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('analytics:read')],
    },
    async (request) => {
      const query = parseRequest(adminUsageAnalyticsQuerySchema, request.query);
      let range: { from: Date; to: Date; bucket: 'hour' | 'day' };
      try {
        range = resolveAnalyticsRange(query);
      } catch (error) {
        throw new ApiError(
          'VALIDATION_ERROR',
          error instanceof Error ? error.message : 'Invalid analytics range.',
        );
      }
      const summary = await service.getAnalyticsSummary({
        from: range.from,
        to: range.to,
        feature: query.feature,
        provider: query.provider,
        model: query.model,
        outcome: query.outcome,
        userId: query.userId,
      });
      return {
        data: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          interval: '[from, to)',
          bucketHint: range.bucket,
          filters: {
            feature: query.feature ?? null,
            provider: query.provider ?? null,
            model: query.model ?? null,
            outcome: query.outcome ?? null,
            userId: query.userId ?? null,
          },
          definitions: {
            attempt:
              'One persisted M37 ai_usage_events row per distinct attemptId (actual provider submission).',
            tokens:
              'Sums include only non-null token columns from provider_reported measurements; unavailable is never coerced to zero.',
            latency:
              'avgLatencyMs is mean(completedAt - startedAt) for attempts with valid timestamps; not end-to-end client latency.',
            cost: 'Monetary cost is not supported by stored data and is omitted.',
          },
          summary: serializeUsageSummary(summary),
        },
      };
    },
  );

  app.get(
    '/admin/usage/timeseries',
    {
      schema: {
        tags: ['admin-usage'],
        summary: 'UTC time-series of AI provider attempts',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('analytics:read')],
    },
    async (request) => {
      const query = parseRequest(adminUsageAnalyticsQuerySchema, request.query);
      let range: { from: Date; to: Date; bucket: 'hour' | 'day' };
      try {
        range = resolveAnalyticsRange(query);
      } catch (error) {
        throw new ApiError(
          'VALIDATION_ERROR',
          error instanceof Error ? error.message : 'Invalid analytics range.',
        );
      }
      const points = await service.getAnalyticsTimeSeries({
        from: range.from,
        to: range.to,
        bucket: range.bucket,
        feature: query.feature,
        provider: query.provider,
        model: query.model,
        outcome: query.outcome,
        userId: query.userId,
      });
      return {
        data: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          interval: '[from, to)',
          bucket: range.bucket,
          points: points.map((point) => ({
            bucketStart: point.bucketStart.toISOString(),
            ...serializeUsageSummary(point),
          })),
          note: 'Buckets with zero matching attempts are omitted.',
        },
      };
    },
  );

  app.get(
    '/admin/usage/breakdown',
    {
      schema: {
        tags: ['admin-usage'],
        summary: 'Grouped AI usage by provider, model, feature, or operation',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('analytics:read')],
    },
    async (request) => {
      const query = parseRequest(adminUsageAnalyticsQuerySchema, request.query);
      const groupBy = query.groupBy ?? 'feature';
      let range: { from: Date; to: Date; bucket: 'hour' | 'day' };
      try {
        range = resolveAnalyticsRange(query);
      } catch (error) {
        throw new ApiError(
          'VALIDATION_ERROR',
          error instanceof Error ? error.message : 'Invalid analytics range.',
        );
      }
      const rows = await service.getAnalyticsBreakdown({
        from: range.from,
        to: range.to,
        groupBy,
        feature: query.feature,
        provider: query.provider,
        model: query.model,
        outcome: query.outcome,
        userId: query.userId,
        limit: query.limit ?? 50,
      });
      return {
        data: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          interval: '[from, to)',
          groupBy,
          rows: rows.map((row) => ({
            key: row.key,
            ...serializeUsageSummary(row),
          })),
        },
      };
    },
  );
}
