import { QueueError } from '../errors/queue-error.js';
import {
  privacyRetentionPayloadSchema,
  type PrivacyRetentionResult,
} from '../jobs/privacy-retention.js';

export interface PrivacyRetentionDeps {
  readonly runRetentionCleanup: () => Promise<{
    readonly verificationsDeleted: number;
    readonly exportsExpired: number;
    readonly resumeImportsCleared: number;
    readonly productAnalyticsDeleted: number;
  }>;
}

export async function processPrivacyRetention(
  payload: unknown,
  deps: PrivacyRetentionDeps,
): Promise<PrivacyRetentionResult> {
  const parsed = privacyRetentionPayloadSchema.safeParse(payload ?? {});
  if (!parsed.success) {
    throw new QueueError('INVALID_PAYLOAD', 'privacy.retention.cleanup payload is invalid.', {
      retryable: false,
    });
  }

  try {
    return await deps.runRetentionCleanup();
  } catch (error) {
    throw new QueueError('INFRASTRUCTURE', 'Failed to process privacy retention cleanup.', {
      retryable: true,
      cause: error,
    });
  }
}
