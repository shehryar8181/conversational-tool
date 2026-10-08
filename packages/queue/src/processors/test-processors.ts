import type { Job } from 'bullmq';

import { QueueError } from '../errors/queue-error.js';
import {
  emptyTestPayloadSchema,
  SYSTEM_ALWAYS_FAIL_JOB,
  SYSTEM_RETRY_ONCE_JOB,
} from '../jobs/test-jobs.js';

export async function processRetryOnce(
  rawPayload: unknown,
  job: Job,
): Promise<{ ok: true; attemptsMade: number }> {
  const parsed = emptyTestPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new QueueError('INVALID_PAYLOAD', 'system.retry-once payload is invalid.', {
      retryable: false,
    });
  }

  // First attempt fails deterministically; later attempts succeed.
  if (job.attemptsMade === 0) {
    throw new QueueError('TRANSIENT_PROCESSING', 'Controlled first-attempt failure.', {
      retryable: true,
    });
  }

  return { ok: true, attemptsMade: job.attemptsMade };
}

export async function processAlwaysFail(rawPayload: unknown): Promise<never> {
  const parsed = emptyTestPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    throw new QueueError('INVALID_PAYLOAD', 'system.always-fail payload is invalid.', {
      retryable: false,
    });
  }

  throw new QueueError('PERMANENT_PROCESSING', 'Controlled permanent failure.', {
    retryable: true,
  });
}

export const retryOnceProcessorName = SYSTEM_RETRY_ONCE_JOB;
export const alwaysFailProcessorName = SYSTEM_ALWAYS_FAIL_JOB;
