import type OpenAI from 'openai';

import { TEXT_GENERATION_BOUNDS } from './bounds.js';
import { createAiProviderError, normalizeProviderFailure } from './errors.js';
import { createOpenAiSdkClient } from './openai-client.js';
import type {
  TextGenerationRequest,
  TextGenerationResponse,
  TextGenerationStatus,
  TextModelProvider,
  TextOutputFormat,
} from './types.js';

export interface OpenAiTextProviderConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly requestTimeoutMs: number;
  readonly client?: OpenAI;
}

export function createOpenAiTextProvider(config: OpenAiTextProviderConfig): TextModelProvider {
  return new OpenAiTextProvider(config);
}

/**
 * OpenAI Responses API adapter for provider-neutral text generation.
 * SDK types stay inside this module.
 */
export class OpenAiTextProvider implements TextModelProvider {
  readonly id = 'openai' as const;
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly defaultTimeoutMs: number;

  constructor(config: OpenAiTextProviderConfig) {
    if (!config.model.trim()) {
      throw createAiProviderError('missing_configuration');
    }
    this.model = config.model.trim();
    this.defaultTimeoutMs = config.requestTimeoutMs;
    this.client = createOpenAiSdkClient({
      apiKey: config.apiKey,
      requestTimeoutMs: config.requestTimeoutMs,
      client: config.client,
    });
  }

  async generate(request: TextGenerationRequest): Promise<TextGenerationResponse> {
    validateTextGenerationRequest(request);

    if (request.abortSignal?.aborted) {
      throw createAiProviderError('cancelled');
    }

    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const outputFormat = request.outputFormat ?? { type: 'text' as const };

    try {
      const response = await this.client.responses.create(
        {
          model: this.model,
          instructions: request.instructions,
          input: request.input,
          max_output_tokens: request.maxOutputTokens,
          store: false,
          ...(outputFormat.type === 'json_schema'
            ? {
                text: {
                  format: {
                    type: 'json_schema' as const,
                    name: outputFormat.name,
                    strict: outputFormat.strict ?? true,
                    schema: outputFormat.schema,
                  },
                },
              }
            : {}),
        },
        {
          signal: request.abortSignal,
          timeout: timeoutMs,
        },
      );

      const text = typeof response.output_text === 'string' ? response.output_text.trim() : '';
      const status = mapCompletionStatus(response.status);

      if (status === 'cancelled') {
        throw createAiProviderError('cancelled');
      }
      if (status === 'failed' || status === 'incomplete') {
        throw createAiProviderError('invalid_response');
      }
      if (!text) {
        throw createAiProviderError('invalid_response');
      }

      return {
        provider: this.id,
        model: typeof response.model === 'string' && response.model ? response.model : this.model,
        status: 'completed',
        text,
        usage: mapUsage(response.usage),
        providerRequestId: typeof response.id === 'string' ? response.id : undefined,
      };
    } catch (error) {
      if (request.abortSignal?.aborted) {
        throw createAiProviderError('cancelled');
      }
      throw normalizeProviderFailure(error);
    }
  }
}

export function validateTextGenerationRequest(request: TextGenerationRequest): void {
  if (typeof request.instructions !== 'string' || typeof request.input !== 'string') {
    throw createAiProviderError('invalid_request');
  }
  if (request.instructions.length > TEXT_GENERATION_BOUNDS.maxInstructionsChars) {
    throw createAiProviderError('invalid_request');
  }
  if (request.input.length > TEXT_GENERATION_BOUNDS.maxInputChars) {
    throw createAiProviderError('invalid_request');
  }
  if (
    !Number.isFinite(request.maxOutputTokens) ||
    request.maxOutputTokens < TEXT_GENERATION_BOUNDS.minOutputTokens ||
    request.maxOutputTokens > TEXT_GENERATION_BOUNDS.maxOutputTokens
  ) {
    throw createAiProviderError('invalid_request');
  }
  if (request.timeoutMs !== undefined) {
    if (
      !Number.isFinite(request.timeoutMs) ||
      request.timeoutMs < TEXT_GENERATION_BOUNDS.minTimeoutMs ||
      request.timeoutMs > TEXT_GENERATION_BOUNDS.maxTimeoutMs
    ) {
      throw createAiProviderError('invalid_request');
    }
  }
  if (
    request.operationId !== undefined &&
    (typeof request.operationId !== 'string' ||
      request.operationId.length > TEXT_GENERATION_BOUNDS.maxOperationIdChars)
  ) {
    throw createAiProviderError('invalid_request');
  }
  validateOutputFormat(request.outputFormat);
}

function validateOutputFormat(format: TextOutputFormat | undefined): void {
  if (!format || format.type === 'text') {
    return;
  }
  if (format.type !== 'json_schema') {
    throw createAiProviderError('invalid_request');
  }
  if (
    !format.name ||
    format.name.length > TEXT_GENERATION_BOUNDS.maxSchemaNameChars ||
    !format.schema ||
    typeof format.schema !== 'object'
  ) {
    throw createAiProviderError('invalid_request');
  }
}

function mapCompletionStatus(status: string | null | undefined): TextGenerationStatus {
  switch (status) {
    case 'completed':
      return 'completed';
    case 'incomplete':
      return 'incomplete';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'cancelled';
    case undefined:
    case null:
      // Some SDK shapes omit status when content is present; treat as completed later if text exists.
      return 'completed';
    default:
      return 'unknown';
  }
}

function mapUsage(
  usage:
    | {
        input_tokens?: number;
        output_tokens?: number;
        total_tokens?: number;
      }
    | null
    | undefined,
): TextGenerationResponse['usage'] {
  if (!usage) {
    return undefined;
  }
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    totalTokens: usage.total_tokens,
  };
}
