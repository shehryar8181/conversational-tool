import { z } from 'zod';

/**
 * Test-only jobs. Registered only when test jobs are enabled.
 */
export const SYSTEM_RETRY_ONCE_JOB = 'system.retry-once' as const;
export const SYSTEM_ALWAYS_FAIL_JOB = 'system.always-fail' as const;

export const emptyTestPayloadSchema = z.object({}).strict();

export type EmptyTestPayload = z.infer<typeof emptyTestPayloadSchema>;
