import { z } from 'zod';

/**
 * Infrastructure-only diagnostic job.
 * Not a product workflow.
 */
export const SYSTEM_PING_JOB = 'system.ping' as const;

export const systemPingPayloadSchema = z.object({
  message: z.string().min(1).max(200),
});

export const systemPingResultSchema = z.object({
  message: z.string().min(1).max(200),
  processedAt: z.string().min(1),
});

export type SystemPingPayload = z.infer<typeof systemPingPayloadSchema>;
export type SystemPingResult = z.infer<typeof systemPingResultSchema>;
