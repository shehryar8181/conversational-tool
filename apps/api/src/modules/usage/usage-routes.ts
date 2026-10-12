import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import {
  requireAdminPermission,
  requireAdminPrincipal,
} from '../admin/require-admin.js';
import { createUsageMeteringService } from './create-usage-metering.js';
import { resolveUsageRange, usageTimeRangeQuerySchema } from './usage-schemas.js';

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
        description: 'Protected aggregate for verifying metering. Full analytics dashboards are M43.',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('analytics:read')],
    },
    async (request) => {
      const query = parseRequest(usageTimeRangeQuerySchema, request.query);
      const range = resolveUsageRange(query);
      const summary = await service.getSystemSummary(range);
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
          },
        },
      };
    },
  );
}
