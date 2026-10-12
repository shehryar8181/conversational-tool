import { QueueError } from '../errors/queue-error.js';
import {
  usagePersistPayloadSchema,
  type UsagePersistPayload,
  type UsagePersistResult,
} from '../jobs/usage-persist.js';

export interface UsagePersistDeps {
  readonly insertIdempotent: (input: {
    readonly attemptId: string;
    readonly correlationId: string;
    readonly userId: string;
    readonly deviceId?: string | null;
    readonly sessionId?: string | null;
    readonly feature: string;
    readonly operation: string;
    readonly promptKey?: string | null;
    readonly promptVersion?: string | null;
    readonly routingPolicyId?: string | null;
    readonly routingRevision?: number | null;
    readonly provider: string;
    readonly model: string;
    readonly providerRequestId?: string | null;
    readonly outcome: string;
    readonly measurementSource: string;
    readonly inputTokens?: number | null;
    readonly outputTokens?: number | null;
    readonly totalTokens?: number | null;
    readonly cachedInputTokens?: number | null;
    readonly reasoningTokens?: number | null;
    readonly audioDurationMs?: number | null;
    readonly startedAt: Date;
    readonly completedAt: Date;
  }) => Promise<{ readonly created: boolean }>;
}

/**
 * Persist a previously failed metering write. Idempotent by attemptId.
 * Does not invoke any AI provider.
 */
export async function processUsagePersist(
  payload: unknown,
  deps: UsagePersistDeps,
): Promise<UsagePersistResult> {
  const parsed = usagePersistPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new QueueError('INVALID_PAYLOAD', 'usage.persist payload is invalid.', {
      retryable: false,
    });
  }
  const data: UsagePersistPayload = parsed.data;
  try {
    const result = await deps.insertIdempotent({
      attemptId: data.attemptId,
      correlationId: data.correlationId,
      userId: data.userId,
      deviceId: data.deviceId,
      sessionId: data.sessionId,
      feature: data.feature,
      operation: data.operation,
      promptKey: data.promptKey ?? null,
      promptVersion: data.promptVersion ?? null,
      routingPolicyId: data.routingPolicyId ?? null,
      routingRevision: data.routingRevision ?? null,
      provider: data.provider,
      model: data.model,
      providerRequestId: data.providerRequestId,
      outcome: data.outcome,
      measurementSource: data.measurementSource,
      inputTokens: data.inputTokens ?? null,
      outputTokens: data.outputTokens ?? null,
      totalTokens: data.totalTokens ?? null,
      cachedInputTokens: data.cachedInputTokens ?? null,
      reasoningTokens: data.reasoningTokens ?? null,
      audioDurationMs: data.audioDurationMs ?? null,
      startedAt: new Date(data.startedAt),
      completedAt: new Date(data.completedAt),
    });
    return { created: result.created, attemptId: data.attemptId };
  } catch (error) {
    throw new QueueError('INFRASTRUCTURE', 'Failed to persist AI usage event.', {
      retryable: true,
      cause: error,
    });
  }
}
