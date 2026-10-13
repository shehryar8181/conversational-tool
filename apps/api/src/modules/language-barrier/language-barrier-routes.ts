import type { FastifyInstance } from 'fastify';

import { isAssistanceServiceError } from '@project/ai';

import { ApiError, isApiError } from '../../errors/api-error.js';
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
import type { FeatureFlagService } from '../feature-flags/feature-flag-service.js';
import { ProductAnalyticsService } from '../product-analytics/product-analytics-service.js';
import { createUsageMeteringService } from '../usage/create-usage-metering.js';
import {
  languageBarrierSuggestReplyRequestSchema,
  languageBarrierTranslateRequestSchema,
} from './language-barrier-schemas.js';
import { LanguageBarrierService } from './language-barrier-service.js';

const languageBarrierRateLimit = createAuthenticatedRateLimitPreHandler(
  createInMemoryRateLimiter({ windowMs: 60_000, max: 60 }),
  'language-barrier',
);
/** Deduplicate identical requestId retries / concurrent posts (M54). */
const languageBarrierCoalescer = createAiRequestCoalescer({ successTtlMs: 60_000 });

function mapAssistanceError(error: unknown): never {
  if (isApiError(error)) {
    throw error;
  }
  if (isAssistanceServiceError(error)) {
    switch (error.code) {
      case 'ASSISTANCE_NOT_CONFIGURED':
        throw new ApiError(
          'DEPENDENCY_UNAVAILABLE',
          'Language barrier assistance is not configured on the server.',
        );
      case 'ASSISTANCE_RATE_LIMITED':
        throw new ApiError(
          'RATE_LIMITED',
          'AI provider rate limit or quota reached. Try again later.',
        );
      case 'ASSISTANCE_QUOTA_EXCEEDED':
        throw new ApiError('QUOTA_EXCEEDED');
      case 'ASSISTANCE_FORBIDDEN':
        throw new ApiError('ENTITLEMENT_DENIED');
      case 'ASSISTANCE_PROVIDER_TIMEOUT':
        throw new ApiError('DEPENDENCY_UNAVAILABLE', 'Translation timed out. Try again.');
      case 'ASSISTANCE_CANCELLED':
        throw new ApiError('CONFLICT', 'The language barrier request was canceled.');
      case 'ASSISTANCE_PROVIDER_REJECTED':
        throw new ApiError(
          'BAD_REQUEST',
          'The configured AI model rejected the language barrier request.',
        );
      case 'ASSISTANCE_INVALID_SETTINGS':
        throw new ApiError(
          'VALIDATION_ERROR',
          'Source text or language pair is missing or invalid.',
        );
      case 'ASSISTANCE_INVALID_MODEL_OUTPUT':
        throw new ApiError('INTERNAL_ERROR', 'Unable to parse the translation response.');
      default:
        throw new ApiError('INTERNAL_ERROR', 'Unable to complete language barrier assistance.');
    }
  }
  throw error;
}

function createService(
  request: { server: FastifyInstance },
  userId: string,
  featureFlags: FeatureFlagService,
): LanguageBarrierService {
  const metering = createUsageMeteringService({
    db: request.server.appContext.database.db,
    logger: request.server.appContext.logger,
    queueService: request.server.appContext.queueService,
  });
  const admission = createQuotaAdmissionService({
    db: request.server.appContext.database.db,
    logger: request.server.appContext.logger,
  });
  const injectedEngine =
    request.server.appContext.languageBarrierTranslationEngineFactory?.() ?? null;
  return new LanguageBarrierService({
    config: request.server.appContext.config.assistance,
    metering,
    admission,
    featureFlags,
    modelRouter: request.server.appContext.modelRouting?.router,
    userId,
    ...(injectedEngine ? { translationEngine: injectedEngine } : {}),
  });
}

export async function registerLanguageBarrierRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/me/language-barrier/translate',
    {
      schema: {
        tags: ['language-barrier'],
        summary: 'Translate a finalized utterance (Language Barrier Assistance)',
        description:
          'Faithful translation of finalized transcript text into a concrete comprehension language. Does not mutate the original transcript or create conversation turns.',
      },
      preHandler: [requireAuthenticated, languageBarrierRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }

      const featureFlags = createFeatureFlagService(request.server.appContext.config.featureFlags);
      featureFlags.requireEnabled('language_barrier', { userId: identity.userId });
      const body = parseRequest(languageBarrierTranslateRequestSchema, request.body);
      try {
        const coalesceKey = aiRequestCoalesceKey(
          'language-barrier-translate',
          identity.userId,
          body.requestId,
        );
        const { value: data, coalesced } = await languageBarrierCoalescer.run(
          coalesceKey,
          () => createService(request, identity.userId, featureFlags).translate(body),
        );
        if (!coalesced) {
          void new ProductAnalyticsService(
            request.server.appContext.database.db,
            request.server.appContext.logger,
          ).recordFeatureUse(identity.userId, 'language_barrier_assistance', 'desktop');
        }
        return { data };
      } catch (error) {
        mapAssistanceError(error);
      }
    },
  );

  app.post(
    '/me/language-barrier/suggest-reply',
    {
      schema: {
        tags: ['language-barrier'],
        summary: 'Suggest a cross-language reply (explicit user request)',
        description:
          'Generates a suggested reply in the target reply language. Distinct from translation. Never auto-sent or spoken.',
      },
      preHandler: [requireAuthenticated, languageBarrierRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }

      const featureFlags = createFeatureFlagService(request.server.appContext.config.featureFlags);
      featureFlags.requireEnabled('language_barrier', { userId: identity.userId });
      const body = parseRequest(languageBarrierSuggestReplyRequestSchema, request.body);
      try {
        const coalesceKey = aiRequestCoalesceKey(
          'language-barrier-suggest',
          identity.userId,
          body.requestId,
        );
        const { value: data, coalesced } = await languageBarrierCoalescer.run(
          coalesceKey,
          () => createService(request, identity.userId, featureFlags).suggestReply(body),
        );
        if (!coalesced) {
          void new ProductAnalyticsService(
            request.server.appContext.database.db,
            request.server.appContext.logger,
          ).recordFeatureUse(identity.userId, 'language_barrier_assistance', 'desktop');
        }
        return { data };
      } catch (error) {
        mapAssistanceError(error);
      }
    },
  );
}
