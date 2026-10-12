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

export interface MeteredAttemptContext {
  readonly attemptId: string;
  readonly userId: string;
  readonly feature: AiUsageFeature;
  readonly operation: AiUsageOperation;
  readonly request: TextGenerationRequest;
}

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
  /**
   * M38 admission hook: runs after attemptId is assigned and before provider I/O.
   * Throwing prevents provider submission. Must not call the provider itself.
   */
  readonly beforeAttempt?: (context: MeteredAttemptContext) => void | Promise<void>;
  /**
   * Optional post-attempt hook (e.g. reservation finalization). Failures are swallowed.
   */
  readonly afterAttempt?: (event: AiUsageEventDraft) => void | Promise<void>;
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
  private readonly beforeAttempt?: MeteredTextModelProviderOptions['beforeAttempt'];
  private readonly afterAttempt?: MeteredTextModelProviderOptions['afterAttempt'];

  constructor(options: MeteredTextModelProviderOptions) {
    this.inner = options.provider;
    this.id = options.provider.id;
    this.recordUsage = options.recordUsage;
    this.defaults = options.defaultAttribution;
    this.beforeAttempt = options.beforeAttempt;
    this.afterAttempt = options.afterAttempt;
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
      promptKey: als?.promptKey ?? this.defaults?.promptKey ?? null,
      promptVersion: als?.promptVersion ?? this.defaults?.promptVersion ?? null,
      routingPolicyId: als?.routingPolicyId ?? this.defaults?.routingPolicyId ?? null,
      routingRevision: als?.routingRevision ?? this.defaults?.routingRevision ?? null,
      provider: this.inner.id,
      startedAt,
    };
    const selectedModel =
      request.model?.trim() || this.inner.defaultModel?.trim() || 'unknown';

    if (userId && this.beforeAttempt) {
      await this.beforeAttempt({
        attemptId,
        userId,
        feature,
        operation,
        request,
      });
    }

    try {
      const response = await invoke(request);
      const completedAt = new Date();
      if (userId) {
        const event: AiUsageEventDraft = {
          ...baseMeta,
          userId,
          model: response.model,
          providerRequestId: response.providerRequestId ?? null,
          outcome: mapStatusToOutcome(response.status),
          usage: normalizeProviderTokenUsage(response.usage),
          completedAt,
        };
        void this.safeRecord(event);
      }
      return response;
    } catch (error) {
      const completedAt = new Date();
      if (userId) {
        const outcome: AiUsageOutcome = resolveErrorOutcome(error, request);
        const event: AiUsageEventDraft = {
          ...baseMeta,
          userId,
          model: selectedModel,
          providerRequestId: null,
          outcome,
          usage: { measurementSource: 'unavailable' },
          completedAt,
        };
        void this.safeRecord(event);
      }
      throw error;
    }
  }

  private async safeRecord(event: AiUsageEventDraft): Promise<void> {
    try {
      await this.recordUsage(event);
    } catch {
      // Metering must not break AI responses.
    }
    if (this.afterAttempt) {
      try {
        await this.afterAttempt(event);
      } catch {
        // Reservation finalization must not break AI responses.
      }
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
