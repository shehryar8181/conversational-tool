import { randomUUID } from 'node:crypto';

import { createAssistanceError, isAssistanceServiceError } from '../assistance/errors.js';
import { isAiProviderError, type AiProviderFailureCategory } from '../provider/errors.js';
import type { TextGenerationRequest, TextModelProvider } from '../provider/types.js';
import { TEXT_GENERATION_BOUNDS } from '../provider/bounds.js';
import { planAnswerGeneration } from './answer-depth-policy.js';
import { buildAnswerInput, buildAnswerInstructions } from './prompt.js';
import {
  ANSWER_JSON_SCHEMA,
  MAX_ANSWER_CHARS,
  answerModelResultSchema,
  normalizeAnswerResult,
} from './result-schema.js';
import type { AnswerEngine, AnswerGenerationRequest, AnswerGenerationResult } from './types.js';
import { isVisionUnderstandingRequest } from './vision-understanding-policy.js';

export const MAX_ANSWER_QUESTION_CHARS = 1_500;
export const MAX_ANSWER_CONTEXT_SEGMENTS = 12;

export interface AnswerEngineConfig {
  readonly textProvider: TextModelProvider;
  readonly maxOutputTokens: number;
  readonly maxAnswerChars?: number;
}

export function createAnswerEngine(config: AnswerEngineConfig): AnswerEngine {
  return new AnswerEngineImpl(config);
}

class AnswerEngineImpl implements AnswerEngine {
  private readonly maxAnswerChars: number;

  constructor(private readonly config: AnswerEngineConfig) {
    this.maxAnswerChars = config.maxAnswerChars ?? MAX_ANSWER_CHARS;
  }

  async generate(request: AnswerGenerationRequest): Promise<AnswerGenerationResult> {
    validateAnswerRequest(request);

    if (request.abortSignal?.aborted) {
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    }

    try {
      const plan = planAnswerGeneration({
        questionText: request.questionText,
        triggerType: request.triggerType,
        responseStyle: request.responseStyle,
        configuredMaxOutputTokens: this.config.maxOutputTokens,
      });
      const generationRequest: TextGenerationRequest = {
        instructions: buildAnswerInstructions(),
        input: buildProviderInput(request),
        maxOutputTokens: plan.maxOutputTokens,
        operationId: `${request.requestId}:answer`,
        abortSignal: request.abortSignal,
        outputFormat: {
          type: 'json_schema' as const,
          name: 'answer_result',
          strict: true,
          schema: ANSWER_JSON_SCHEMA as unknown as Record<string, unknown>,
        },
      };
      const response = this.config.textProvider.generateStream
        ? await this.config.textProvider.generateStream(generationRequest, {
            onDelta: request.onDelta,
          })
        : await this.config.textProvider.generate(generationRequest);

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

      const validated = answerModelResultSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      const normalized = normalizeAnswerResult(validated.data);
      if (!normalized.answerText || normalized.answerText.length > this.maxAnswerChars) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      return {
        answerId: randomUUID(),
        questionId: request.questionId,
        status: 'completed',
        answerText: normalized.answerText,
        responseLanguage: normalized.responseLanguage,
        requiresPersonalization: normalized.requiresPersonalization,
        usage: response.usage,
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

export function validateAnswerRequest(request: AnswerGenerationRequest): void {
  if (!request.questionId.trim() || !request.requestId.trim()) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  const question = request.questionText.trim();
  if (!question || question.length > MAX_ANSWER_QUESTION_CHARS) {
    throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
  }

  const vision = isVisionUnderstandingRequest(request);
  if (vision) {
    validateScreenImage(request.screenImage);
    if (request.segments.length > MAX_ANSWER_CONTEXT_SEGMENTS) {
      throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
    }
    return;
  }

  if (request.segments.length === 0 || request.segments.length > MAX_ANSWER_CONTEXT_SEGMENTS) {
    throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
  }
}

function validateScreenImage(image: AnswerGenerationRequest['screenImage']): void {
  if (!image) {
    throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
  }
  if (!image.captureId.trim()) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  if (
    !(image.bytes instanceof Uint8Array) ||
    image.bytes.byteLength < 1 ||
    image.bytes.byteLength > TEXT_GENERATION_BOUNDS.maxImageBytes
  ) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
  if (
    !Number.isFinite(image.width) ||
    !Number.isFinite(image.height) ||
    image.width < 1 ||
    image.height < 1
  ) {
    throw createAssistanceError('ASSISTANCE_INVALID_SETTINGS', 'invalid_output');
  }
}

/** Text-only string, or multimodal parts when an explicit screenshot is attached. */
export function buildProviderInput(
  request: AnswerGenerationRequest,
): TextGenerationRequest['input'] {
  const text = buildAnswerInput(request);
  if (!isVisionUnderstandingRequest(request) || !request.screenImage) {
    return text;
  }
  return [
    { type: 'input_text', text },
    {
      type: 'input_image',
      mimeType: request.screenImage.mimeType,
      data: request.screenImage.bytes,
    },
  ];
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
