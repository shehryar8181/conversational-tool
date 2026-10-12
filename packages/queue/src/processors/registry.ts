import type { Job } from 'bullmq';

import { QueueError } from '../errors/queue-error.js';
import { SYSTEM_PING_JOB } from '../jobs/system-ping.js';
import { SYSTEM_ALWAYS_FAIL_JOB, SYSTEM_RETRY_ONCE_JOB } from '../jobs/test-jobs.js';
import { NOTIFICATION_EMAIL_DELIVER_JOB } from '../jobs/notification-email-deliver.js';
import { PRIVACY_EXPORT_JOB } from '../jobs/privacy-export.js';
import { PRIVACY_PURGE_JOB } from '../jobs/privacy-purge.js';
import { PRIVACY_RETENTION_JOB } from '../jobs/privacy-retention.js';
import { USAGE_PERSIST_JOB } from '../jobs/usage-persist.js';
import { processSystemPing } from './system-ping-processor.js';
import { processAlwaysFail, processRetryOnce } from './test-processors.js';

export type JobProcessor = (payload: unknown, job: Job) => Promise<unknown>;

const INJECTABLE_JOBS = new Set<string>([
  USAGE_PERSIST_JOB,
  NOTIFICATION_EMAIL_DELIVER_JOB,
  PRIVACY_EXPORT_JOB,
  PRIVACY_PURGE_JOB,
  PRIVACY_RETENTION_JOB,
]);

export function createProcessorRegistry(options?: {
  enableTestJobs?: boolean;
  /** Domain processors that need injected deps (e.g. usage.persist + DB). */
  additionalProcessors?: ReadonlyMap<string, JobProcessor> | Record<string, JobProcessor>;
}): Map<string, JobProcessor> {
  const registry = new Map<string, JobProcessor>();

  registry.set(SYSTEM_PING_JOB, async (payload) => processSystemPing(payload));

  if (options?.enableTestJobs) {
    registry.set(SYSTEM_RETRY_ONCE_JOB, async (payload, job) => processRetryOnce(payload, job));
    registry.set(SYSTEM_ALWAYS_FAIL_JOB, async (payload) => processAlwaysFail(payload));
  }

  if (options?.additionalProcessors) {
    const extra =
      options.additionalProcessors instanceof Map
        ? options.additionalProcessors
        : Object.entries(options.additionalProcessors);
    for (const [name, processor] of extra) {
      if (INJECTABLE_JOBS.has(name) || !registry.has(name)) {
        registry.set(name, processor);
      }
    }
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
