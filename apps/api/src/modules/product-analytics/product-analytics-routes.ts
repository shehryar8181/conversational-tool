import type { FastifyInstance } from 'fastify';
import {
  productAnalyticsIngestBodySchema,
  updateProductAnalyticsConsentSchema,
} from '@project/validation';

import { ApiError } from '../../errors/api-error.js';
import {
  createAuthenticatedRateLimitPreHandler,
  createInMemoryRateLimiter,
} from '../../lib/in-memory-rate-limit.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import {
  requireAdminPermission,
  requireAdminPrincipal,
} from '../admin/require-admin.js';
import { adminProductAnalyticsQuerySchema } from './product-analytics-schemas.js';
import { ProductAnalyticsService } from './product-analytics-service.js';

const PRODUCT_ANALYTICS_INGEST_BODY_LIMIT = 32 * 1024;

const ingestRateLimit = createAuthenticatedRateLimitPreHandler(
  createInMemoryRateLimiter({ windowMs: 60_000, max: 60 }),
  'product-analytics-ingest',
);

const consentRateLimit = createAuthenticatedRateLimitPreHandler(
  createInMemoryRateLimiter({ windowMs: 60_000, max: 30 }),
  'product-analytics-consent',
);

export async function registerProductAnalyticsRoutes(app: FastifyInstance): Promise<void> {
  const service = new ProductAnalyticsService(
    app.appContext.database.db,
    app.appContext.logger,
  );

  app.get(
    '/me/privacy/analytics',
    {
      schema: {
        tags: ['privacy', 'product-analytics'],
        summary: 'Get product analytics consent',
        description:
          'Returns whether first-party product analytics collection is enabled. Defaults to false.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const consent = await service.getConsent(identity.userId);
      return { data: consent };
    },
  );

  app.patch(
    '/me/privacy/analytics',
    {
      schema: {
        tags: ['privacy', 'product-analytics'],
        summary: 'Update product analytics consent',
        description:
          'Opt in or out of first-party product analytics. Opt-out stops future collection; it does not delete prior events (use account deletion).',
      },
      preHandler: [requireAuthenticated, consentRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const body = parseRequest(updateProductAnalyticsConsentSchema, request.body);
      const headerSurface = request.headers['x-client-surface'];
      const surface =
        typeof headerSurface === 'string' && headerSurface.toLowerCase() === 'desktop'
          ? 'desktop'
          : 'web';
      const consent = await service.setConsent(identity.userId, body.enabled, surface);
      return { data: consent };
    },
  );

  app.post(
    '/me/product-analytics/events',
    {
      schema: {
        tags: ['product-analytics'],
        summary: 'Ingest product analytics events',
        description:
          'Accepts allowlisted, validated product analytics events. Server re-checks consent and associates the authenticated user. Failures must not break product flows on the client.',
      },
      preHandler: [requireAuthenticated, ingestRateLimit],
      bodyLimit: PRODUCT_ANALYTICS_INGEST_BODY_LIMIT,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const body = parseRequest(productAnalyticsIngestBodySchema, request.body);
      const result = await service.ingest(identity.userId, body);
      return { data: result };
    },
  );
}

export async function registerAdminProductAnalyticsRoutes(app: FastifyInstance): Promise<void> {
  const service = new ProductAnalyticsService(
    app.appContext.database.db,
    app.appContext.logger,
  );

  app.get(
    '/admin/product-analytics/summary',
    {
      schema: {
        tags: ['admin-product-analytics'],
        summary: 'Aggregate product analytics (admin)',
        description:
          'M52 product adoption aggregates. Distinct from M43 AI usage analytics. No user identifiers or raw event payloads.',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('analytics:read')],
    },
    async (request) => {
      const query = parseRequest(adminProductAnalyticsQuerySchema, request.query);
      const report = await service.getAdminReport(query);
      return { data: report };
    },
  );
}
