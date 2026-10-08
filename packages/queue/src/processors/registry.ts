import type { Job } from 'bullmq';

import { QueueError } from '../errors/queue-error.js';
import { SYSTEM_PING_JOB } from '../jobs/system-ping.js';
import { SYSTEM_ALWAYS_FAIL_JOB, SYSTEM_RETRY_ONCE_JOB } from '../jobs/test-jobs.js';
import { processSystemPing } from './system-ping-processor.js';
import { processAlwaysFail, processRetryOnce } from './test-processors.js';

export type JobProcessor = (payload: unknown, job: Job) => Promise<unknown>;

export function createProcessorRegistry(options?: {
  enableTestJobs?: boolean;
}): Map<string, JobProcessor> {
  const registry = new Map<string, JobProcessor>();

  registry.set(SYSTEM_PING_JOB, async (payload) => processSystemPing(payload));

  if (options?.enableTestJobs) {
    registry.set(SYSTEM_RETRY_ONCE_JOB, async (payload, job) => processRetryOnce(payload, job));
    registry.set(SYSTEM_ALWAYS_FAIL_JOB, async (payload) => processAlwaysFail(payload));
  }

  return registry;
}

export function resolveProcessor(
  registry: Map<string, JobProcessor>,
  jobName: string,
): JobProcessor {
  const processor = registry.get(jobName);
  if (!processor) {
    throw new QueueError('UNKNOWN_JOB_TYPE', 'Unknown job type.', {
      retryable: false,
    });
  }
  return processor;
}
