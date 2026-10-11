import { createAssistanceError, isAssistanceServiceError } from '../assistance/errors.js';
import { isAiProviderError, type AiProviderFailureCategory } from '../provider/errors.js';
import type { TextModelProvider } from '../provider/types.js';
import { buildDetectionInput, buildDetectionInstructions } from './prompt.js';
import {
  QUESTION_DETECTION_JSON_SCHEMA,
  normalizeDetectionResult,
  questionDetectionModelResultSchema,
} from './result-schema.js';
import type {
  QuestionDetectionRequest,
  QuestionDetectionResult,
  QuestionDetectionService,
} from './types.js';

export interface QuestionDetectionServiceConfig {
  readonly textProvider: TextModelProvider;
  readonly maxOutputTokens: number;
}

export function createQuestionDetectionService(
  config: QuestionDetectionServiceConfig,
): QuestionDetectionService {
  return new QuestionDetectionServiceImpl(config);
}

class QuestionDetectionServiceImpl implements QuestionDetectionService {
  constructor(private readonly config: QuestionDetectionServiceConfig) {}

  async detect(request: QuestionDetectionRequest): Promise<QuestionDetectionResult> {
    if (request.abortSignal?.aborted) {
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    }
    if (request.segments.length === 0) {
      throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
    }

    try {
      const response = await this.config.textProvider.generate({
        instructions: buildDetectionInstructions(),
        input: buildDetectionInput(request),
        maxOutputTokens: this.config.maxOutputTokens,
        operationId: `${request.requestId}:detect`,
        abortSignal: request.abortSignal,
        outputFormat: {
          type: 'json_schema',
          name: 'question_detection_result',
          strict: true,
          schema: QUESTION_DETECTION_JSON_SCHEMA as unknown as Record<string, unknown>,
        },
      });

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

      const validated = questionDetectionModelResultSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      const normalized = normalizeDetectionResult(validated.data);
      if (
        normalized.sourceSegmentId &&
        !request.segments.some((segment) => segment.segmentId === normalized.sourceSegmentId)
      ) {
        return {
          shouldSuggest: normalized.shouldSuggest,
          triggerType: normalized.triggerType,
          questionText: normalized.questionText,
          responseLanguage: normalized.responseLanguage,
          utteranceCompleteness: normalized.utteranceCompleteness,
        };
      }

      return {
        shouldSuggest: normalized.shouldSuggest,
        triggerType: normalized.triggerType,
        questionText: normalized.questionText,
        sourceSegmentId: normalized.sourceSegmentId,
        responseLanguage: normalized.responseLanguage,
        utteranceCompleteness: normalized.utteranceCompleteness,
      };
    } catch (error) {
      if (request.abortSignal?.aborted) {
        throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
      }
      if (isAssistanceServiceError(error)) {
        throw error;
      }
      throw mapProviderError(error);
    }
  }
}

function mapProviderError(error: unknown) {
  if (!isAiProviderError(error)) {
    return createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
      cause: error,
    });
  }
  return mapCategory(error.category, error);
}

function mapCategory(category: AiProviderFailureCategory, cause: unknown) {
  switch (category) {
    case 'missing_configuration':
      return createAssistanceError('ASSISTANCE_NOT_CONFIGURED', 'missing_configuration', { cause });
    case 'authentication_failed':
      return createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'provider_auth', { cause });
    case 'unsupported_model':
    case 'invalid_request':
      return createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'unsupported_configuration', {
        cause,
      });
    case 'invalid_response':
      return createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output', { cause });
    case 'rate_limited':
    case 'quota_exceeded':
      return createAssistanceError('ASSISTANCE_RATE_LIMITED', 'rate_limited', { cause });
    case 'timeout':
      return createAssistanceError('ASSISTANCE_PROVIDER_TIMEOUT', 'timeout', { cause });
    case 'cancelled':
      return createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled', { cause });
    case 'network_error':
    case 'provider_unavailable':
    case 'unknown_provider_error':
      return createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause,
      });
    default: {
      const _exhaustive: never = category;
      return createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause: _exhaustive,
      });
    }
  }
}
