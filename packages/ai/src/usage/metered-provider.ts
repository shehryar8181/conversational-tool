import { randomUUID } from 'node:crypto';

import { isAiProviderError } from '../provider/errors.js';
import type {
  TextGenerationRequest,
  TextGenerationResponse,
  TextGenerationStreamHandlers,
  TextModelProvider,
} from '../provider/types.js';
import { getAiUsageAttribution } from './attribution-context.js';
import { normalizeProviderTokenUsage } from './normalize-usage.js';
import {
  inferFeatureFromOperationId,
  inferOperationFromFeature,
  type AiUsageAttribution,
  type AiUsageEventDraft,
  type AiUsageFeature,
  type AiUsageOperation,
  type AiUsageOutcome,
  type AiUsageRecorder,
} from './types.js';

export interface MeteredTextModelProviderOptions {
  readonly provider: TextModelProvider;
  readonly recordUsage: AiUsageRecorder;
  /**
   * Default attribution when ALS context is absent.
   * Prefer runWithAiUsageAttribution at the trusted boundary.
   */
  readonly defaultAttribution?: Partial<AiUsageAttribution> & {
    readonly feature?: AiUsageFeature;
    readonly operation?: AiUsageOperation;
  };
}

/**
 * Canonical M37 metering wrapper: one usage event per actual provider attempt.
 * Does not change generation results when metering persistence fails (recorder must swallow).
 */
export function createMeteredTextModelProvider(
  options: MeteredTextModelProviderOptions,
): TextModelProvider {
  return new MeteredTextModelProvider(options);
}

class MeteredTextModelProvider implements TextModelProvider {
  readonly id: TextModelProvider['id'];
  private readonly inner: TextModelProvider;
  private readonly recordUsage: AiUsageRecorder;
  private readonly defaults: MeteredTextModelProviderOptions['defaultAttribution'];

  constructor(options: MeteredTextModelProviderOptions) {
    this.inner = options.provider;
    this.id = options.provider.id;
    this.recordUsage = options.recordUsage;
    this.defaults = options.defaultAttribution;
  }

  async generate(request: TextGenerationRequest): Promise<TextGenerationResponse> {
    return this.runAttempt(request, (req) => this.inner.generate(req));
  }

  async generateStream(
    request: TextGenerationRequest,
    handlers?: TextGenerationStreamHandlers,
  ): Promise<TextGenerationResponse> {
    if (!this.inner.generateStream) {
      return this.generate(request);
    }
    const stream = this.inner.generateStream.bind(this.inner);
    return this.runAttempt(request, (req) => stream(req, handlers));
  }

  private async runAttempt(
    request: TextGenerationRequest,
    invoke: (request: TextGenerationRequest) => Promise<TextGenerationResponse>,
  ): Promise<TextGenerationResponse> {
    const startedAt = new Date();
    const attemptId = randomUUID();
    const als = getAiUsageAttribution();
    const fallbackFeature = als?.feature ?? this.defaults?.feature ?? 'unknown';
    const feature = inferFeatureFromOperationId(request.operationId, fallbackFeature);
    // When operationId refines the feature (e.g. :detect), derive operation from it.
    const operation =
      feature !== fallbackFeature
        ? inferOperationFromFeature(feature)
        : (als?.operation ??
          this.defaults?.operation ??
          inferOperationFromFeature(feature));
    const userId = als?.userId ?? this.defaults?.userId;
    const correlationId =
      als?.correlationId ??
      request.operationId?.split(':')[0] ??
      attemptId;

    const baseMeta = {
      attemptId,
      correlationId,
      userId: userId ?? '',
      deviceId: als?.deviceId ?? this.defaults?.deviceId ?? null,
      sessionId: als?.sessionId ?? this.defaults?.sessionId ?? null,
      feature,
      operation,
      provider: this.inner.id,
      startedAt,
    };

    try {
      const response = await invoke(request);
      const completedAt = new Date();
      if (userId) {
        void this.safeRecord({
          ...baseMeta,
          userId,
          model: response.model,
          providerRequestId: response.providerRequestId ?? null,
          outcome: mapStatusToOutcome(response.status),
          usage: normalizeProviderTokenUsage(response.usage),
          completedAt,
        });
      }
      return response;
    } catch (error) {
      const completedAt = new Date();
      if (userId) {
        const outcome: AiUsageOutcome = resolveErrorOutcome(error, request);
        void this.safeRecord({
          ...baseMeta,
          userId,
          model: 'unknown',
          providerRequestId: null,
          outcome,
          usage: { measurementSource: 'unavailable' },
          completedAt,
        });
      }
      throw error;
    }
  }

  private async safeRecord(event: AiUsageEventDraft): Promise<void> {
    try {
      await this.recordUsage(event);
    } catch {
      // Metering must not break AI responses. Persistence errors are handled by the recorder.
    }
  }
}

function mapStatusToOutcome(
  status: TextGenerationResponse['status'],
): AiUsageOutcome {
  switch (status) {
    case 'completed':
      return 'succeeded';
    case 'cancelled':
      return 'cancelled';
    case 'incomplete':
      return 'incomplete';
    case 'failed':
    case 'unknown':
    default:
      return 'failed';
  }
}

function resolveErrorOutcome(
  error: unknown,
  request: TextGenerationRequest,
): AiUsageOutcome {
  if (request.abortSignal?.aborted) {
    return 'cancelled';
  }
  if (isAiProviderError(error) && error.category === 'cancelled') {
    return 'cancelled';
  }
  if (isAiProviderError(error) && error.category === 'timeout') {
    return 'incomplete';
  }
  return 'failed';
}
