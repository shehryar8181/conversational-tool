import { QueueError } from '../errors/queue-error.js';
import {
  privacyPurgePayloadSchema,
  type PrivacyPurgeResult,
} from '../jobs/privacy-purge.js';

export interface PrivacyPurgeDeps {
  readonly processDeletionRequest: (input: {
    readonly deletionRequestId: string;
    readonly userId: string;
  }) => Promise<{ readonly status: 'completed' | 'failed' | 'skipped' }>;
}

export async function processPrivacyPurge(
  payload: unknown,
  deps: PrivacyPurgeDeps,
): Promise<PrivacyPurgeResult> {
  const parsed = privacyPurgePayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new QueueError('INVALID_PAYLOAD', 'privacy.account.purge payload is invalid.', {
      retryable: false,
    });
  }

  try {
    const result = await deps.processDeletionRequest(parsed.data);
    return {
      deletionRequestId: parsed.data.deletionRequestId,
      status: result.status,
    };
  } catch (error) {
    const retryable =
      error instanceof Error &&
      'retryable' in error &&
      Boolean((error as { retryable?: unknown }).retryable);
    throw new QueueError(
      retryable ? 'INFRASTRUCTURE' : 'INVALID_PAYLOAD',
      'Failed to process privacy account purge.',
      { retryable, cause: error },
    );
  }
}
