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
  recoverTruncatedAnswerPayload,
} from './result-schema.js';
import type { AnswerEngine, AnswerGenerationRequest, AnswerGenerationResult } from './types.js';
import { hasScreenImage } from './vision-understanding-policy.js';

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
        // Screen/vision must not use `:answer` — that routes to answer_generation
        // (text catalog entry, often imageInput:false) and falsely rejects vision models.
        operationId: `${request.requestId}:${resolveAnswerOperationSuffix(request)}`,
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

      const modelResult = parseAnswerModelPayload(rawText);
      if (!modelResult) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      const normalized = normalizeAnswerResult(modelResult);
      const answerText = normalized.answerText.slice(0, this.maxAnswerChars).trim();
      if (!answerText) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      return {
        answerId: randomUUID(),
        questionId: request.questionId,
        status: 'completed',
        answerText,
        responseLanguage: normalized.responseLanguage,
        requiresPersonalization: normalized.requiresPersonalization,
        providerRequestId: response.providerRequestId,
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

  if (hasScreenImage(request)) {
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

/**
 * Operation-id suffix used by metering + M41 routing.
 * Vision / screen-coding / screen-debugging must map to image-capable catalog entries.
 */
export function resolveAnswerOperationSuffix(request: AnswerGenerationRequest): string {
  if (!hasScreenImage(request) || !request.screenImage) {
    return 'answer';
  }
  if (request.screenTask === 'coding') {
    return 'screen-code';
  }
  if (request.screenTask === 'debugging') {
    return 'screen-debug';
  }
  return 'vision';
}

/** Text-only string, or multimodal parts when an explicit screenshot is attached. */
export function buildProviderInput(
  request: AnswerGenerationRequest,
): TextGenerationRequest['input'] {
  const text = buildAnswerInput(request);
  if (!hasScreenImage(request) || !request.screenImage) {
    return text;
  }
  return [
    { type: 'input_text', text },
    {
      type: 'input_image',
      mimeType: request.screenImage.mimeType,
      data: request.screenImage.bytes,
      detail: 'high',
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

/**
 * Parse structured answer JSON; recover truncated payloads instead of hard-failing
 * when the provider cut off mid-string under the output-token budget.
 */
function parseAnswerModelPayload(rawText: string): ReturnType<typeof answerModelResultSchema.parse> | null {
  try {
    const parsedJson = JSON.parse(rawText) as unknown;
    const validated = answerModelResultSchema.safeParse(parsedJson);
    if (validated.success) {
      return validated.data;
    }
  } catch {
    // fall through to truncation recovery
  }

  const recovered = recoverTruncatedAnswerPayload(rawText);
  if (!recovered) {
    return null;
  }
  const validated = answerModelResultSchema.safeParse(recovered);
  return validated.success ? validated.data : null;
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
