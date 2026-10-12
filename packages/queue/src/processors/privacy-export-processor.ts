import { QueueError } from '../errors/queue-error.js';
import {
  privacyExportPayloadSchema,
  type PrivacyExportResult,
} from '../jobs/privacy-export.js';

export interface PrivacyExportDeps {
  readonly processExportRequest: (input: {
    readonly exportRequestId: string;
    readonly userId: string;
  }) => Promise<{ readonly status: 'ready' | 'failed' | 'skipped' }>;
}

export async function processPrivacyExport(
  payload: unknown,
  deps: PrivacyExportDeps,
): Promise<PrivacyExportResult> {
  const parsed = privacyExportPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new QueueError('INVALID_PAYLOAD', 'privacy.export.generate payload is invalid.', {
      retryable: false,
    });
  }

  try {
    const result = await deps.processExportRequest(parsed.data);
    return {
      exportRequestId: parsed.data.exportRequestId,
      status: result.status,
    };
  } catch (error) {
    const retryable =
      error instanceof Error &&
      'retryable' in error &&
      Boolean((error as { retryable?: unknown }).retryable);
    throw new QueueError(
      retryable ? 'INFRASTRUCTURE' : 'INVALID_PAYLOAD',
      'Failed to process privacy export.',
      { retryable, cause: error },
    );
  }
}
