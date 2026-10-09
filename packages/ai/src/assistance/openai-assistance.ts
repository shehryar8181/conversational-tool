import OpenAI from 'openai';

import { safeAssistanceErrorMessage, type AssistanceErrorCode } from '@project/realtime';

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

export interface OpenAiAssistanceServiceConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly requestTimeoutMs: number;
  readonly maxOutputTokens: number;
  readonly client?: OpenAI;
}

export function createOpenAiAssistanceService(
  config: OpenAiAssistanceServiceConfig,
): ConversationAssistanceService {
  return new OpenAiAssistanceService(config);
}

export class OpenAiAssistanceService implements ConversationAssistanceService {
  private readonly client: OpenAI;

  constructor(private readonly config: OpenAiAssistanceServiceConfig) {
    if (!config.apiKey) {
      throw createAssistanceError('ASSISTANCE_NOT_CONFIGURED', 'missing_configuration');
    }
    this.client =
      config.client ??
      new OpenAI({
        apiKey: config.apiKey,
        timeout: config.requestTimeoutMs,
        maxRetries: 0,
      });
  }

  async generate(request: AssistanceGenerationRequest): Promise<AssistanceGenerationResult> {
    if (request.abortSignal?.aborted) {
      throw createAssistanceError('ASSISTANCE_CANCELLED', 'cancelled');
    }
    if (request.segments.length === 0) {
      throw createAssistanceError('ASSISTANCE_INSUFFICIENT_CONTEXT', 'invalid_output');
    }

    try {
      const response = await this.client.responses.create(
        {
          model: this.config.model,
          instructions: buildAssistanceInstructions(),
          input: buildAssistanceInput(request),
          max_output_tokens: this.config.maxOutputTokens,
          store: false,
          text: {
            format: {
              type: 'json_schema',
              name: 'assistance_result',
              strict: true,
              schema: ASSISTANCE_JSON_SCHEMA,
            },
          },
        },
        { signal: request.abortSignal },
      );

      const rawText = response.output_text?.trim() ?? '';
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
      throw mapProviderError(error);
    }
  }
}

function mapProviderError(error: unknown): Error {
  const status =
    error && typeof error === 'object' && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : undefined;
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : '';

  if (code === 'ETIMEDOUT' || /timeout/i.test(message) || status === 408) {
    return createAssistanceError('ASSISTANCE_PROVIDER_TIMEOUT', 'timeout');
  }
  if (status === 401 || status === 403 || /invalid.?api.?key/i.test(message)) {
    return createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'provider_auth');
  }
  if (status === 429 || /rate.?limit/i.test(message)) {
    return createAssistanceError('ASSISTANCE_RATE_LIMITED', 'rate_limited');
  }
  if (status === 400 || /unsupported.?schema|unsupported/i.test(message)) {
    return createAssistanceError('ASSISTANCE_PROVIDER_REJECTED', 'unsupported_configuration');
  }
  return createAssistanceError('ASSISTANCE_PROVIDER_UNAVAILABLE', 'provider_unavailable');
}

export function createAssistanceError(
  code: AssistanceErrorCode,
  category: AssistanceProviderFailureCategory,
): Error & { code: AssistanceErrorCode; category: AssistanceProviderFailureCategory } {
  const error = new Error(safeAssistanceErrorMessage(code)) as Error & {
    code: AssistanceErrorCode;
    category: AssistanceProviderFailureCategory;
  };
  error.code = code;
  error.category = category;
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
