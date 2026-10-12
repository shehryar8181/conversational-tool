import {
  createAssistanceError,
  createTextModelProvider,
  createTranslationEngine,
  isAiProviderError,
  isAssistanceServiceError,
  type TranslationEngine,
} from '@project/ai';
import type { AssistanceConfig } from '@project/config';

import type {
  LanguageBarrierSuggestReplyRequest,
  LanguageBarrierSuggestReplyResponse,
  LanguageBarrierTranslateRequest,
  LanguageBarrierTranslateResponse,
} from './language-barrier-schemas.js';

export interface LanguageBarrierServiceDeps {
  readonly config: AssistanceConfig;
  readonly translationEngine?: TranslationEngine;
}

export class LanguageBarrierService {
  private readonly translationEngine: TranslationEngine;

  constructor(deps: LanguageBarrierServiceDeps) {
    if (deps.translationEngine) {
      this.translationEngine = deps.translationEngine;
      return;
    }
    if (!deps.config.enabled || !deps.config.openaiApiKey) {
      throw createAssistanceError('ASSISTANCE_NOT_CONFIGURED', 'missing_configuration');
    }
    const textProvider = createTextModelProvider({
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
      const result = await this.translationEngine.translate({
        requestId: body.requestId,
        sourceText: body.sourceText,
        sourceLanguage: body.sourceLanguage ?? null,
        targetLanguage: body.targetLanguage,
        formality: body.formality,
      });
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
      const result = await this.translationEngine.suggestReply({
        requestId: body.requestId,
        originalUtterance: body.originalUtterance,
        translatedUtterance: body.translatedUtterance ?? null,
        userInstruction: body.userInstruction,
        replyLanguage: body.replyLanguage,
        explanationLanguage: body.explanationLanguage ?? null,
      });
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
