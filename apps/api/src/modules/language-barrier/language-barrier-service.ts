import {
  createAssistanceError,
  createTextModelProvider,
  createTranslationEngine,
  isAiProviderError,
  isAssistanceServiceError,
  runWithAiUsageAttributionAsync,
  type TranslationEngine,
} from '@project/ai';
import type { AssistanceConfig } from '@project/config';
import type { ModelRouter } from '@project/models';

import type { QuotaAdmissionService } from '../entitlements/quota-admission-service.js';
import { createRoutedEntitledTextProvider } from '../model-routing/create-routed-entitled-provider.js';
import type { FeatureFlagService } from '../feature-flags/feature-flag-service.js';
import type { UsageMeteringService } from '../usage/usage-metering-service.js';
import type {
  LanguageBarrierSuggestReplyRequest,
  LanguageBarrierSuggestReplyResponse,
  LanguageBarrierTranslateRequest,
  LanguageBarrierTranslateResponse,
} from './language-barrier-schemas.js';

export interface LanguageBarrierServiceDeps {
  readonly config: AssistanceConfig;
  readonly translationEngine?: TranslationEngine;
  readonly metering?: UsageMeteringService;
  readonly admission?: QuotaAdmissionService;
  readonly featureFlags?: FeatureFlagService;
  readonly modelRouter?: ModelRouter;
  readonly userId?: string;
}

export class LanguageBarrierService {
  private readonly translationEngine: TranslationEngine;
  private readonly userId: string | undefined;

  constructor(deps: LanguageBarrierServiceDeps) {
    this.userId = deps.userId;
    if (deps.translationEngine) {
      this.translationEngine = deps.translationEngine;
      return;
    }
    if (!deps.config.enabled || !deps.config.openaiApiKey) {
      throw createAssistanceError('ASSISTANCE_NOT_CONFIGURED', 'missing_configuration');
    }
    const textProvider =
      deps.metering && deps.admission && deps.modelRouter
        ? createRoutedEntitledTextProvider({
            router: deps.modelRouter,
            routingOperation: 'translation',
            provider: deps.config.textProvider,
            apiKey: deps.config.openaiApiKey,
            fallbackModel: deps.config.model,
            requestTimeoutMs: deps.config.requestTimeoutMs,
            metering: deps.metering,
            admission: deps.admission,
            defaultFeature: 'translation',
            defaultOperation: 'translation',
            featureFlags: deps.featureFlags,
            featureFlagKey: 'language_barrier',
          })
        : createTextModelProvider({
            provider: deps.config.textProvider,
            apiKey: deps.config.openaiApiKey,
            model: deps.config.model,
            requestTimeoutMs: deps.config.requestTimeoutMs,
          });
    this.translationEngine = createTranslationEngine({
      textProvider,
      maxOutputTokens: Math.min(deps.config.maxOutputTokens, 1_024),
    });
  }

  async translate(body: LanguageBarrierTranslateRequest): Promise<LanguageBarrierTranslateResponse> {
    try {
      const run = () =>
        this.translationEngine.translate({
          requestId: body.requestId,
          sourceText: body.sourceText,
          sourceLanguage: body.sourceLanguage ?? null,
          targetLanguage: body.targetLanguage,
          formality: body.formality,
        });
      const result = this.userId
        ? await runWithAiUsageAttributionAsync(
            {
              userId: this.userId,
              feature: 'translation',
              operation: 'translation',
              correlationId: body.requestId,
            },
            run,
          )
        : await run();
      return {
        requestId: result.requestId,
        translationId: result.translationId,
        originalText: result.originalText,
        translatedText: result.translatedText,
        sourceLanguage: result.sourceLanguage,
        targetLanguage: result.targetLanguage,
        ambiguityNote: result.ambiguityNote,
        status: result.status,
      };
    } catch (error) {
      if (isAssistanceServiceError(error) || isAiProviderError(error)) {
        throw error;
      }
      throw createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause: error,
      });
    }
  }

  async suggestReply(
    body: LanguageBarrierSuggestReplyRequest,
  ): Promise<LanguageBarrierSuggestReplyResponse> {
    try {
      const run = () =>
        this.translationEngine.suggestReply({
          requestId: body.requestId,
          originalUtterance: body.originalUtterance,
          translatedUtterance: body.translatedUtterance ?? null,
          userInstruction: body.userInstruction,
          replyLanguage: body.replyLanguage,
          explanationLanguage: body.explanationLanguage ?? null,
        });
      const result = this.userId
        ? await runWithAiUsageAttributionAsync(
            {
              userId: this.userId,
              feature: 'suggested_reply',
              operation: 'translation',
              correlationId: body.requestId,
            },
            run,
          )
        : await run();
      return {
        requestId: result.requestId,
        suggestionId: result.suggestionId,
        replyText: result.replyText,
        explanationText: result.explanationText,
        replyLanguage: result.replyLanguage,
        status: result.status,
      };
    } catch (error) {
      if (isAssistanceServiceError(error) || isAiProviderError(error)) {
        throw error;
      }
      throw createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause: error,
      });
    }
  }
}
