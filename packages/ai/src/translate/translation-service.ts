import { randomUUID } from 'node:crypto';

import { createAssistanceError, isAssistanceServiceError } from '../assistance/errors.js';
import { isAiProviderError, type AiProviderFailureCategory } from '../provider/errors.js';
import type { TextGenerationRequest, TextModelProvider } from '../provider/types.js';
import {
  isConcreteLanguagePreference,
  normalizeLanguagePairTag,
  sameLanguagePrimary,
} from './language-pair.js';
import {
  buildSuggestReplyInput,
  buildSuggestReplyInstructions,
  buildTranslationInput,
  buildTranslationInstructions,
} from './prompt.js';
import {
  MAX_SUGGEST_REPLY_CHARS,
  MAX_TRANSLATION_CHARS,
  SUGGEST_REPLY_JSON_SCHEMA,
  TRANSLATION_JSON_SCHEMA,
  suggestReplyModelResultSchema,
  translationModelResultSchema,
} from './result-schema.js';
import type {
  LanguageBarrierSuggestReplyRequest,
  LanguageBarrierSuggestReplyResult,
  TranslationEngine,
  TranslationRequest,
  TranslationResult,
} from './types.js';

export const MAX_TRANSLATION_SOURCE_CHARS = 1_500;
export const MAX_SUGGEST_INSTRUCTION_CHARS = 1_500;
export const MIN_TRANSLATION_SOURCE_CHARS = 1;

export interface TranslationEngineConfig {
  readonly textProvider: TextModelProvider;
  readonly maxOutputTokens: number;
}

export function createTranslationEngine(config: TranslationEngineConfig): TranslationEngine {
  return new TranslationEngineImpl(config);
}

class TranslationEngineImpl implements TranslationEngine {
  constructor(private readonly config: TranslationEngineConfig) {}

  async translate(request: TranslationRequest): Promise<TranslationResult> {
    validateTranslationRequest(request);

    if (request.abortSignal?.aborted) {
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    }

    const sourceText = request.sourceText.trim();
    const targetLanguage = normalizeLanguagePairTag(request.targetLanguage)!;
    const sourceLanguage = normalizeLanguagePairTag(request.sourceLanguage ?? null);

    if (sameLanguagePrimary(sourceLanguage, targetLanguage)) {
      return {
        translationId: randomUUID(),
        requestId: request.requestId,
        originalText: sourceText,
        translatedText: sourceText,
        sourceLanguage,
        targetLanguage,
        ambiguityNote: null,
        status: 'skipped_same_language',
      };
    }

    try {
      const generationRequest: TextGenerationRequest = {
        instructions: buildTranslationInstructions({
          sourceLanguage,
          targetLanguage,
          formality: request.formality ?? 'neutral',
        }),
        input: buildTranslationInput(sourceText),
        maxOutputTokens: this.config.maxOutputTokens,
        operationId: `${request.requestId}:translate`,
        abortSignal: request.abortSignal,
        outputFormat: {
          type: 'json_schema' as const,
          name: 'translation_result',
          strict: true,
          schema: TRANSLATION_JSON_SCHEMA as unknown as Record<string, unknown>,
        },
      };

      const response = await this.config.textProvider.generate(generationRequest);
      if (response.status !== 'completed') {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      const rawText = response.text.trim();
      if (!rawText) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText) as unknown;
      } catch {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      const validated = translationModelResultSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      const translatedText = validated.data.translatedText.trim();
      if (!translatedText || translatedText.length > MAX_TRANSLATION_CHARS) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      return {
        translationId: randomUUID(),
        requestId: request.requestId,
        originalText: sourceText,
        translatedText,
        sourceLanguage,
        targetLanguage,
        ambiguityNote: validated.data.ambiguityNote?.trim() || null,
        status: 'completed',
      };
    } catch (error) {
      throw mapProviderError(error);
    }
  }

  async suggestReply(
    request: LanguageBarrierSuggestReplyRequest,
  ): Promise<LanguageBarrierSuggestReplyResult> {
    validateSuggestReplyRequest(request);

    if (request.abortSignal?.aborted) {
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    }

    const replyLanguage = normalizeLanguagePairTag(request.replyLanguage)!;
    const explanationLanguage = normalizeLanguagePairTag(request.explanationLanguage ?? null);

    try {
      const generationRequest: TextGenerationRequest = {
        instructions: buildSuggestReplyInstructions({
          replyLanguage,
          explanationLanguage,
        }),
        input: buildSuggestReplyInput({
          originalUtterance: request.originalUtterance,
          translatedUtterance: request.translatedUtterance?.trim() || null,
          userInstruction: request.userInstruction,
        }),
        maxOutputTokens: this.config.maxOutputTokens,
        operationId: `${request.requestId}:suggest-reply`,
        abortSignal: request.abortSignal,
        outputFormat: {
          type: 'json_schema' as const,
          name: 'language_barrier_suggest_reply',
          strict: true,
          schema: SUGGEST_REPLY_JSON_SCHEMA as unknown as Record<string, unknown>,
        },
      };

      const response = await this.config.textProvider.generate(generationRequest);
      if (response.status !== 'completed') {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      const rawText = response.text.trim();
      if (!rawText) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText) as unknown;
      } catch {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      const validated = suggestReplyModelResultSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      const replyText = validated.data.replyText.trim();
      if (!replyText || replyText.length > MAX_SUGGEST_REPLY_CHARS) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      return {
        suggestionId: randomUUID(),
        requestId: request.requestId,
        replyText,
        explanationText: validated.data.explanationText?.trim() || null,
        replyLanguage,
        status: 'completed',
      };
    } catch (error) {
      throw mapProviderError(error);
    }
  }
}

export function validateTranslationRequest(request: TranslationRequest): void {
  if (!request.requestId?.trim()) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  const source = request.sourceText?.trim() ?? '';
  if (source.length < MIN_TRANSLATION_SOURCE_CHARS || source.length > MAX_TRANSLATION_SOURCE_CHARS) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  if (!isConcreteLanguagePreference(request.targetLanguage)) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
}

export function validateSuggestReplyRequest(request: LanguageBarrierSuggestReplyRequest): void {
  if (!request.requestId?.trim()) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  const original = request.originalUtterance?.trim() ?? '';
  if (original.length < 1 || original.length > MAX_TRANSLATION_SOURCE_CHARS) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  const instruction = request.userInstruction?.trim() ?? '';
  if (instruction.length < 1 || instruction.length > MAX_SUGGEST_INSTRUCTION_CHARS) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  if (!isConcreteLanguagePreference(request.replyLanguage)) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
}

function mapProviderError(error: unknown): never {
  if (isAssistanceServiceError(error)) {
    throw error;
  }
  if (!isAiProviderError(error)) {
    throw createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
      cause: error,
    });
  }
  throw mapCategory(error.category, error);
}

function mapCategory(category: AiProviderFailureCategory, cause: unknown): never {
  switch (category) {
    case 'missing_configuration':
      throw createAssistanceError('ASSISTANCE_NOT_CONFIGURED', 'missing_configuration', { cause });
    case 'authentication_failed':
      throw createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'provider_auth', { cause });
    case 'unsupported_model':
    case 'invalid_request':
      throw createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'unsupported_configuration', {
        cause,
      });
    case 'invalid_response':
      throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output', { cause });
    case 'rate_limited':
    case 'quota_exceeded':
      throw createAssistanceError('ASSISTANCE_RATE_LIMITED', 'rate_limited', { cause });
    case 'timeout':
      throw createAssistanceError('ASSISTANCE_PROVIDER_TIMEOUT', 'timeout', { cause });
    case 'cancelled':
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled', { cause });
    case 'network_error':
    case 'provider_unavailable':
    case 'unknown_provider_error':
      throw createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause,
      });
    default: {
      const _exhaustive: never = category;
      throw createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause: _exhaustive,
      });
    }
  }
}
