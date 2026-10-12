import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import {
  requireAdminPermission,
  requireAdminPrincipal,
} from '../admin/require-admin.js';

/**
 * Privileged operational metrics snapshot (M51).
 * Not a public metrics scrape endpoint — requires admin:access.
 * Does not expose secrets, payloads, or personal data.
 */
export async function registerAdminObservabilityRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/admin/observability/metrics',
    {
      schema: {
        tags: ['admin'],
        summary: 'Operational metrics snapshot',
        description:
          'In-process counters/histograms for HTTP and queue outcomes. Not product analytics.',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('admin:access')],
    },
    async (request) => {
      if (!request.adminPrincipal) {
        throw new ApiError('FORBIDDEN');
      }
      return {
        data: {
          service: app.appContext.config.serviceName,
          environment: app.appContext.config.environment,
          remoteErrorReporting: Boolean(
            app.appContext.config.observability?.errorReportEnabled,
          ),
          metrics: app.appContext.metrics.snapshot(),
        },
      };
    },
  );
}
