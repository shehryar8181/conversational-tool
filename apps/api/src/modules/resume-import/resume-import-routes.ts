import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import {
  aiRequestCoalesceKey,
  createAiRequestCoalescer,
} from '../../lib/ai-request-coalescer.js';
import {
  createAuthenticatedRateLimitPreHandler,
  createInMemoryRateLimiter,
} from '../../lib/in-memory-rate-limit.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import { createQuotaAdmissionService } from '../entitlements/create-quota-admission.js';
import { createFeatureFlagService } from '../feature-flags/create-feature-flag-service.js';
import { ProductAnalyticsService } from '../product-analytics/product-analytics-service.js';
import { createUsageMeteringService } from '../usage/create-usage-metering.js';
import {
  analyzeResumeImportSchema,
  confirmResumeImportSchema,
  createResumeImportSchema,
  updateResumeImportDraftSchema,
} from './resume-import-schemas.js';
import { ResumeImportService } from './resume-import-service.js';

/** Base64 JSON upload ceiling (~5 MiB raw + encoding overhead). */
const RESUME_UPLOAD_BODY_LIMIT_BYTES = 8 * 1024 * 1024;
const resumeUploadRateLimit = createAuthenticatedRateLimitPreHandler(
  createInMemoryRateLimiter({ windowMs: 60_000, max: 20 }),
  'resume-upload',
);
const resumeAnalyzeRateLimit = createAuthenticatedRateLimitPreHandler(
  createInMemoryRateLimiter({ windowMs: 60_000, max: 20 }),
  'resume-analyze',
);
/** Coalesce concurrent analyze of the same import (M54). */
const resumeAnalyzeCoalescer = createAiRequestCoalescer({ successTtlMs: 60_000 });

export async function registerResumeImportRoutes(app: FastifyInstance): Promise<void> {
  const metering = createUsageMeteringService({
    db: app.appContext.database.db,
    logger: app.appContext.logger,
    queueService: app.appContext.queueService,
  });
  const admission = createQuotaAdmissionService({
    db: app.appContext.database.db,
    logger: app.appContext.logger,
  });
  const featureFlags = createFeatureFlagService(app.appContext.config.featureFlags);
  const service = new ResumeImportService({
    db: app.appContext.database.db,
    resumeConfig: app.appContext.config.resumeImport,
    assistance: app.appContext.config.assistance,
    metering,
    admission,
    featureFlags,
    modelRouter: app.appContext.modelRouting?.router,
  });

  app.post(
    '/me/resume-imports',
    {
      bodyLimit: RESUME_UPLOAD_BODY_LIMIT_BYTES,
      schema: {
        tags: ['resume-import'],
        summary: 'Upload a resume/CV and extract text',
        description:
          'Accepts PDF, DOCX, or TXT. Extracts text server-side without sending content to an AI provider.',
      },
      preHandler: [requireAuthenticated, resumeUploadRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const body = parseRequest(createResumeImportSchema, request.body);
      const data = await service.createFromUpload(identity.userId, body);
      return { data };
    },
  );

  app.get(
    '/me/resume-imports/pending',
    {
      schema: {
        tags: ['resume-import'],
        summary: 'Get the latest active resume import for the signed-in user',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const pending = await service.getPendingForUser(identity.userId);
      return { data: { import: pending } };
    },
  );

  app.get(
    '/me/resume-imports/:importId',
    {
      schema: {
        tags: ['resume-import'],
        summary: 'Get a resume import owned by the signed-in user',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = request.params as { importId?: string };
      if (!params.importId) {
        throw new ApiError('BAD_REQUEST', 'Import id is required.');
      }
      const data = await service.getForUser(identity.userId, params.importId);
      return { data };
    },
  );

  app.post(
    '/me/resume-imports/:importId/analyze',
    {
      schema: {
        tags: ['resume-import'],
        summary: 'Authorize AI analysis of extracted resume text',
        description:
          'Requires explicit authorizeProviderAnalysis=true. Sends extracted text (not the binary file) to the configured AI provider.',
      },
      preHandler: [requireAuthenticated, resumeAnalyzeRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = request.params as { importId?: string };
      const importId = params.importId;
      if (!importId) {
        throw new ApiError('BAD_REQUEST', 'Import id is required.');
      }
      featureFlags.requireEnabled('resume_ai_analysis', { userId: identity.userId });
      parseRequest(analyzeResumeImportSchema, request.body);
      const coalesceKey = aiRequestCoalesceKey('resume-analyze', identity.userId, importId);
      const { value: data } = await resumeAnalyzeCoalescer.run(coalesceKey, () =>
        service.analyze(identity.userId, importId),
      );
      return { data };
    },
  );

  app.put(
    '/me/resume-imports/:importId/draft',
    {
      schema: {
        tags: ['resume-import'],
        summary: 'Update the reviewed structured draft before save',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = request.params as { importId?: string };
      if (!params.importId) {
        throw new ApiError('BAD_REQUEST', 'Import id is required.');
      }
      const body = parseRequest(updateResumeImportDraftSchema, request.body);
      const data = await service.updateDraft(identity.userId, params.importId, body.draft);
      return { data };
    },
  );

  app.post(
    '/me/resume-imports/:importId/confirm',
    {
      schema: {
        tags: ['resume-import'],
        summary: 'Confirm reviewed facts into the professional profile',
        description:
          'Does not enable personalization. Conflicting existing fields require acceptedOverwriteFields.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = request.params as { importId?: string };
      if (!params.importId) {
        throw new ApiError('BAD_REQUEST', 'Import id is required.');
      }
      const body = parseRequest(confirmResumeImportSchema, request.body);
      const data = await service.confirm(identity.userId, params.importId, body);
      void new ProductAnalyticsService(
        request.server.appContext.database.db,
        request.server.appContext.logger,
      ).recordFeatureUse(identity.userId, 'resume_profile_assistance', 'desktop');
      return { data };
    },
  );

  app.delete(
    '/me/resume-imports/:importId',
    {
      schema: {
        tags: ['resume-import'],
        summary: 'Discard an unfinished resume import',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = request.params as { importId?: string };
      if (!params.importId) {
        throw new ApiError('BAD_REQUEST', 'Import id is required.');
      }
      const data = await service.discard(identity.userId, params.importId);
      return { data };
    },
  );
}
