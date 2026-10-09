import { safeAssistanceErrorMessage, type AssistanceErrorCode } from '@project/realtime';

import { isAiProviderError, type AiProviderFailureCategory } from '../provider/errors.js';
import { createTextModelProvider } from '../provider/registry.js';
import type { TextModelProvider } from '../provider/types.js';
import { buildAssistanceInput, buildAssistanceInstructions } from './prompt.js';
import {
  ASSISTANCE_JSON_SCHEMA,
  assistanceModelResultSchema,
  normalizeAssistanceResult,
} from './result-schema.js';
import type {
  AssistanceGenerationRequest,
  AssistanceGenerationResult,
  AssistanceProviderFailureCategory,
  ConversationAssistanceService,
} from './types.js';

export interface ConversationAssistanceServiceConfig {
  readonly textProvider: TextModelProvider;
  readonly maxOutputTokens: number;
  readonly model?: string;
}

export interface OpenAiAssistanceServiceConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly requestTimeoutMs: number;
  readonly maxOutputTokens: number;
  /** @deprecated Prefer injecting via createConversationAssistanceService + createTextModelProvider. */
  readonly client?: import('openai').default;
}

/**
 * Feature-facing assistance service. Depends only on TextModelProvider.
 */
export function createConversationAssistanceService(
  config: ConversationAssistanceServiceConfig,
): ConversationAssistanceService {
  return new ConversationAssistanceServiceImpl(config);
}

/**
 * Convenience factory that wires the OpenAI text provider for assistance.
 * Prefer createConversationAssistanceService + createTextModelProvider in new code.
 */
export function createOpenAiAssistanceService(
  config: OpenAiAssistanceServiceConfig,
): ConversationAssistanceService {
  const textProvider = createTextModelProvider({
    provider: 'openai',
    apiKey: config.apiKey,
    model: config.model,
    requestTimeoutMs: config.requestTimeoutMs,
    client: config.client,
  });
  return createConversationAssistanceService({
    textProvider,
    maxOutputTokens: config.maxOutputTokens,
    model: config.model,
  });
}

class ConversationAssistanceServiceImpl implements ConversationAssistanceService {
  constructor(private readonly config: ConversationAssistanceServiceConfig) {}

  async generate(request: AssistanceGenerationRequest): Promise<AssistanceGenerationResult> {
    if (request.abortSignal?.aborted) {
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    }
    if (request.segments.length === 0) {
      throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
    }

    try {
      const response = await this.config.textProvider.generate({
        instructions: buildAssistanceInstructions(),
        input: buildAssistanceInput(request),
        maxOutputTokens: this.config.maxOutputTokens,
        operationId: request.requestId,
        abortSignal: request.abortSignal,
        outputFormat: {
          type: 'json_schema',
          name: 'assistance_result',
          strict: true,
          schema: ASSISTANCE_JSON_SCHEMA as unknown as Record<string, unknown>,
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

      const validated = assistanceModelResultSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
      }

      return normalizeAssistanceResult(validated.data);
    } catch (error) {
      if (request.abortSignal?.aborted) {
        throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
      }
      if (isAssistanceServiceError(error)) {
        throw error;
      }
      throw mapProviderErrorToAssistance(error);
    }
  }
}

function mapProviderErrorToAssistance(error: unknown) {
  if (isAiProviderError(error)) {
    return mapCategoryToAssistanceError(error.category);
  }
  // Defensive: unexpected failures become unavailable without leaking details.
  return createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable');
}

function mapCategoryToAssistanceError(category: AiProviderFailureCategory) {
  switch (category) {
    case 'missing_configuration':
      return createAssistanceError('ASSISTANCE_NOT_CONFIGURED', 'missing_configuration');
    case 'authentication_failed':
      return createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'provider_auth');
    case 'unsupported_model':
    case 'invalid_request':
      return createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'unsupported_configuration');
    case 'invalid_response':
      return createAssistanceError('ASSISTANCE_INVALID_MODEL_OUTPUT', 'invalid_output');
    case 'rate_limited':
    case 'quota_exceeded':
      return createAssistanceError('ASSISTANCE_RATE_LIMITED', 'rate_limited');
    case 'timeout':
      return createAssistanceError('ASSISTANCE_PROVIDER_TIMEOUT', 'timeout');
    case 'cancelled':
      return createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    case 'network_error':
    case 'provider_unavailable':
    case 'unknown_provider_error':
      return createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable');
    default: {
      const _exhaustive: never = category;
      return createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable', {
        cause: _exhaustive,
      });
    }
  }
}

export function createAssistanceError(
  code: AssistanceErrorCode,
  category: AssistanceProviderFailureCategory,
  options?: { cause?: unknown },
): Error & { code: AssistanceErrorCode; category: AssistanceProviderFailureCategory } {
  const error = new Error(safeAssistanceErrorMessage(code)) as Error & {
    code: AssistanceErrorCode;
    category: AssistanceProviderFailureCategory;
  };
  error.code = code;
  error.category = category;
  if (options?.cause !== undefined) {
    Object.defineProperty(error, 'cause', { value: options.cause, enumerable: false });
  }
  return error;
}

export function isAssistanceServiceError(
  error: unknown,
): error is Error & { code: AssistanceErrorCode; category: AssistanceProviderFailureCategory } {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string' &&
    String((error as { code: string }).code).startsWith('ASSISTANCE_'),
  );
}
