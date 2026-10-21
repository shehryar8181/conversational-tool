import type OpenAI from 'openai';

import { TEXT_GENERATION_BOUNDS } from './bounds.js';
import { createAiProviderError, normalizeProviderFailure } from './errors.js';
import { createOpenAiSdkClient } from './openai-client.js';
import type {
  TextGenerationRequest,
  TextGenerationResponse,
  TextGenerationStatus,
  TextGenerationStreamHandlers,
  TextInputImageMimeType,
  TextInputPart,
  TextModelProvider,
  TextOutputFormat,
} from './types.js';
import { TEXT_INPUT_IMAGE_MIME_TYPES } from './types.js';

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
  readonly defaultModel: string;
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly defaultTimeoutMs: number;

  constructor(config: OpenAiTextProviderConfig) {
    if (!config.model.trim()) {
      throw createAiProviderError('missing_configuration');
    }
    this.model = config.model.trim();
    this.defaultModel = this.model;
    this.defaultTimeoutMs = config.requestTimeoutMs;
    this.client = createOpenAiSdkClient({
      apiKey: config.apiKey,
      requestTimeoutMs: config.requestTimeoutMs,
      client: config.client,
    });
  }

  private resolveModel(request: TextGenerationRequest): string {
    const override = request.model?.trim();
    return override && override.length > 0 ? override : this.model;
  }

  async generate(request: TextGenerationRequest): Promise<TextGenerationResponse> {
    validateTextGenerationRequest(request);

    if (request.abortSignal?.aborted) {
      throw createAiProviderError('cancelled');
    }

    const model = this.resolveModel(request);
    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const outputFormat = request.outputFormat ?? { type: 'text' as const };

    try {
      const response = await this.client.responses.create(
        buildResponsesCreateParams(model, request, outputFormat),
        {
          signal: request.abortSignal,
          timeout: timeoutMs,
        },
      );

      return finalizeResponse(this.id, model, response);
    } catch (error) {
      if (request.abortSignal?.aborted) {
        throw createAiProviderError('cancelled');
      }
      throw normalizeProviderFailure(error);
    }
  }

  async generateStream(
    request: TextGenerationRequest,
    handlers?: TextGenerationStreamHandlers,
  ): Promise<TextGenerationResponse> {
    validateTextGenerationRequest(request);

    if (request.abortSignal?.aborted) {
      throw createAiProviderError('cancelled');
    }

    const model = this.resolveModel(request);
    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const outputFormat = request.outputFormat ?? { type: 'text' as const };

    try {
      const created = await this.client.responses.create(
        {
          ...buildResponsesCreateParams(model, request, outputFormat),
          stream: true,
        },
        {
          signal: request.abortSignal,
          timeout: timeoutMs,
        },
      );

      // Official SDK returns an async-iterable stream. Non-iterable shapes (tests /
      // unexpected SDK responses) are normalized into a single-completion stream.
      const stream =
        created &&
        typeof created === 'object' &&
        Symbol.asyncIterator in created &&
        typeof (created as AsyncIterable<unknown>)[Symbol.asyncIterator] === 'function'
          ? (created as AsyncIterable<unknown>)
          : (async function* () {
              const text =
                created &&
                typeof created === 'object' &&
                'output_text' in created &&
                typeof (created as { output_text?: unknown }).output_text === 'string'
                  ? (created as { output_text: string }).output_text
                  : '';
              if (text) {
                yield { type: 'response.output_text.delta', delta: text };
              }
              yield { type: 'response.completed', response: created };
            })();

      let accumulated = '';
      let emittedVisible = '';
      let responseModel = model;
      let providerRequestId: string | undefined;
      let usage: TextGenerationResponse['usage'];

      for await (const event of stream) {
        if (request.abortSignal?.aborted) {
          throw createAiProviderError('cancelled');
        }
        const eventType =
          event && typeof event === 'object' && 'type' in event
            ? String((event as { type: unknown }).type)
            : '';
        if (eventType === 'response.output_text.delta') {
          const delta =
            event && typeof event === 'object' && 'delta' in event
              ? String((event as { delta: unknown }).delta ?? '')
              : '';
          if (delta) {
            accumulated += delta;
            if (outputFormat.type === 'json_schema') {
              const visible = extractJsonStringField(accumulated, 'answerText') ?? '';
              if (visible.length > emittedVisible.length) {
                const piece = visible.slice(emittedVisible.length);
                emittedVisible = visible;
                handlers?.onDelta?.(piece);
              }
            } else {
              handlers?.onDelta?.(delta);
              emittedVisible += delta;
            }
          }
        }
        if (eventType === 'response.completed') {
          const response =
            event && typeof event === 'object' && 'response' in event
              ? (event as unknown as { response?: Record<string, unknown> }).response
              : undefined;
          if (response) {
            if (typeof response.output_text === 'string' && response.output_text) {
              accumulated = response.output_text;
            }
            if (typeof response.model === 'string' && response.model) {
              responseModel = response.model;
            }
            if (typeof response.id === 'string') {
              providerRequestId = response.id;
            }
            usage = mapUsage(
              response.usage as {
                input_tokens?: number;
                output_tokens?: number;
                total_tokens?: number;
              },
            );
          }
        }
      }

      const text = accumulated.trim();
      if (!text) {
        throw createAiProviderError('invalid_response');
      }
      return {
        provider: this.id,
        model: responseModel,
        status: 'completed',
        text,
        usage,
        providerRequestId,
      };
    } catch (error) {
      if (request.abortSignal?.aborted) {
        throw createAiProviderError('cancelled');
      }
      throw normalizeProviderFailure(error);
    }
  }
}

function buildResponsesCreateParams(
  model: string,
  request: TextGenerationRequest,
  outputFormat: TextOutputFormat,
): Record<string, unknown> {
  return {
    model,
    instructions: request.instructions,
    input: mapResponsesInput(request.input),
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
  };
}

/**
 * Map provider-neutral input to OpenAI Responses API `input`.
 * Image bytes are encoded here only — never logged.
 */
export function mapResponsesInput(
  input: TextGenerationRequest['input'],
): string | readonly Record<string, unknown>[] {
  if (typeof input === 'string') {
    return input;
  }

  const content: Record<string, unknown>[] = [];
  for (const part of input) {
    if (part.type === 'input_text') {
      content.push({ type: 'input_text', text: part.text });
      continue;
    }
    const base64 = Buffer.from(part.data).toString('base64');
    content.push({
      type: 'input_image',
      image_url: `data:${part.mimeType};base64,${base64}`,
      // High detail preserves readable code, signatures, and compiler errors on screen captures.
      detail: part.detail ?? 'high',
    });
  }

  return [
    {
      role: 'user',
      content,
    },
  ];
}

function finalizeResponse(
  provider: 'openai',
  fallbackModel: string,
  response: {
    output_text?: string | null;
    status?: string | null;
    model?: string | null;
    id?: string | null;
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      total_tokens?: number;
    } | null;
  },
): TextGenerationResponse {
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
    provider,
    model: typeof response.model === 'string' && response.model ? response.model : fallbackModel,
    status: 'completed',
    text,
    usage: mapUsage(response.usage),
    providerRequestId: typeof response.id === 'string' ? response.id : undefined,
  };
}

/** Best-effort extraction of a JSON string field from a partial JSON document. */
export function extractJsonStringField(partialJson: string, field: string): string | null {
  const pattern = new RegExp(`"${field}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)`);
  const match = pattern.exec(partialJson);
  if (!match) {
    return null;
  }
  try {
    return JSON.parse(`"${match[1]}"`) as string;
  } catch {
    return match[1] ?? null;
  }
}

export function validateTextGenerationRequest(request: TextGenerationRequest): void {
  if (typeof request.instructions !== 'string') {
    throw createAiProviderError('invalid_request');
  }
  if (request.instructions.length > TEXT_GENERATION_BOUNDS.maxInstructionsChars) {
    throw createAiProviderError('invalid_request');
  }
  validateTextGenerationInput(request.input);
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

const ALLOWED_IMAGE_MIME = new Set<string>(TEXT_INPUT_IMAGE_MIME_TYPES);

export function validateTextGenerationInput(input: TextGenerationRequest['input']): void {
  if (typeof input === 'string') {
    if (input.length > TEXT_GENERATION_BOUNDS.maxInputChars) {
      throw createAiProviderError('invalid_request');
    }
    return;
  }

  if (!Array.isArray(input) || input.length === 0) {
    throw createAiProviderError('invalid_request');
  }

  let imageCount = 0;
  let textChars = 0;
  for (const part of input as readonly TextInputPart[]) {
    if (!part || typeof part !== 'object') {
      throw createAiProviderError('invalid_request');
    }
    if (part.type === 'input_text') {
      if (typeof part.text !== 'string') {
        throw createAiProviderError('invalid_request');
      }
      textChars += part.text.length;
      continue;
    }
    if (part.type === 'input_image') {
      imageCount += 1;
      if (imageCount > TEXT_GENERATION_BOUNDS.maxInputImages) {
        throw createAiProviderError('invalid_request');
      }
      if (!ALLOWED_IMAGE_MIME.has(part.mimeType)) {
        throw createAiProviderError('invalid_request');
      }
      if (
        !(part.data instanceof Uint8Array) ||
        part.data.byteLength < 1 ||
        part.data.byteLength > TEXT_GENERATION_BOUNDS.maxImageBytes
      ) {
        throw createAiProviderError('invalid_request');
      }
      continue;
    }
    throw createAiProviderError('invalid_request');
  }

  if (textChars > TEXT_GENERATION_BOUNDS.maxInputChars) {
    throw createAiProviderError('invalid_request');
  }
}

export function isTextInputImageMimeType(value: string): value is TextInputImageMimeType {
  return ALLOWED_IMAGE_MIME.has(value);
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
        input_tokens_details?: { cached_tokens?: number };
        output_tokens_details?: { reasoning_tokens?: number };
        cached_tokens?: number;
        reasoning_tokens?: number;
      }
    | null
    | undefined,
): TextGenerationResponse['usage'] {
  if (!usage) {
    return undefined;
  }
  const cachedInputTokens =
    usage.input_tokens_details?.cached_tokens ?? usage.cached_tokens;
  const reasoningTokens =
    usage.output_tokens_details?.reasoning_tokens ?? usage.reasoning_tokens;
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    totalTokens: usage.total_tokens,
    cachedInputTokens,
    reasoningTokens,
  };
}
