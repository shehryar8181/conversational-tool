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
import { ProductAnalyticsService } from '../product-analytics/product-analytics-service.js';
import { createUsageMeteringService } from '../usage/create-usage-metering.js';
import { screenVisionUnderstandRequestSchema } from './screen-vision-schemas.js';
import { ScreenVisionService } from './screen-vision-service.js';

/** Allow a single PNG up to the desktop capture ceiling (base64 JSON body). */
const SCREEN_VISION_BODY_LIMIT_BYTES = 12 * 1024 * 1024;
const screenVisionRateLimit = createAuthenticatedRateLimitPreHandler(
  createInMemoryRateLimiter({ windowMs: 60_000, max: 30 }),
  'screen-vision',
);
/** Deduplicate identical requestId retries / concurrent posts (M54). */
const screenVisionCoalescer = createAiRequestCoalescer({ successTtlMs: 60_000 });

function mapAssistanceError(error: unknown): never {
  if (isApiError(error)) {
    throw error;
  }
  if (isAssistanceServiceError(error)) {
    switch (error.code) {
      case 'ASSISTANCE_NOT_CONFIGURED':
        throw new ApiError(
          'DEPENDENCY_UNAVAILABLE',
          'Vision understanding is not configured on the server.',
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
        throw new ApiError('DEPENDENCY_UNAVAILABLE', 'Vision analysis timed out. Try again.');
      case 'ASSISTANCE_CANCELLED':
        throw new ApiError('CONFLICT', 'Vision analysis was canceled.');
      case 'ASSISTANCE_PROVIDER_REJECTED': {
        if (error.category === 'provider_auth') {
          throw new ApiError(
            'DEPENDENCY_UNAVAILABLE',
            'The AI provider rejected authentication for this vision request. Check the server API key.',
          );
        }
        if (error.category === 'unsupported_configuration') {
          throw new ApiError(
            'BAD_REQUEST',
            'The AI provider rejected this image request. Confirm OPENAI_VISION_MODEL (or OPENAI_MODEL) supports image input and that the server is using the vision routing path.',
          );
        }
        throw new ApiError(
          'BAD_REQUEST',
          'The AI provider rejected this image request. Try again or check the model configuration.',
        );
      }
      case 'ASSISTANCE_INVALID_SETTINGS':
        throw new ApiError(
          'VALIDATION_ERROR',
          'The screenshot is missing, invalid, or too large.',
        );
      default:
        throw new ApiError('INTERNAL_ERROR', 'Unable to analyze the screenshot.');
    }
  }
  throw error;
}

export async function registerScreenVisionRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/me/screen-vision/understand',
    {
      bodyLimit: SCREEN_VISION_BODY_LIMIT_BYTES,
      schema: {
        tags: ['screen-vision'],
        summary: 'Analyze a captured screenshot (vision, coding, or debugging)',
        description:
          'Explicit multimodal screen analysis. purpose=understand (M27 default) returns grounded visual explanation; purpose=coding (M28) applies Coding Mode policies; purpose=debugging (M29) applies Debugging Mode policies to visible failure evidence. Requires authentication and a user-initiated client action with consent.',
      },
      preHandler: [requireAuthenticated, screenVisionRateLimit],
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }

      const featureFlags = createFeatureFlagService(request.server.appContext.config.featureFlags);
      featureFlags.requireEnabled('screen_vision', { userId: identity.userId });
      const body = parseRequest(screenVisionUnderstandRequestSchema, request.body);
      const config = request.server.appContext.config.assistance;
      const metering = createUsageMeteringService({
        db: request.server.appContext.database.db,
        logger: request.server.appContext.logger,
        queueService: request.server.appContext.queueService,
      });
      const admission = createQuotaAdmissionService({
        db: request.server.appContext.database.db,
        logger: request.server.appContext.logger,
      });

      try {
        const coalesceKey = aiRequestCoalesceKey(
          'screen-vision',
          identity.userId,
          body.requestId,
        );
        const { value: data, coalesced } = await screenVisionCoalescer.run(coalesceKey, async () => {
          const injectedEngine =
            request.server.appContext.screenVisionAnswerEngineFactory?.() ?? null;
          const service = new ScreenVisionService({
            config,
            metering,
            admission,
            featureFlags,
            modelRouter: request.server.appContext.modelRouting?.router,
            userId: identity.userId,
            ...(injectedEngine ? { answerEngine: injectedEngine } : {}),
          });
          return service.understand(body);
        });
        if (!coalesced) {
          const analytics = new ProductAnalyticsService(
            request.server.appContext.database.db,
            request.server.appContext.logger,
          );
          const feature =
            body.purpose === 'coding'
              ? ('coding_assistance' as const)
              : body.purpose === 'debugging'
                ? ('debugging_assistance' as const)
                : ('screen_assistance' as const);
          void analytics.recordFeatureUse(identity.userId, feature, 'desktop');
        }
        return { data };
      } catch (error) {
        mapAssistanceError(error);
      }
    },
  );
}
