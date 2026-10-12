import { z } from 'zod';

/**
 * Execute account deletion purge phases (M50).
 * Payload is request ids only — never personal content.
 */
export const PRIVACY_PURGE_JOB = 'privacy.account.purge' as const;

export const privacyPurgePayloadSchema = z
  .object({
    deletionRequestId: z.string().uuid(),
    userId: z.string().uuid(),
  })
  .strict();

export const privacyPurgeResultSchema = z.object({
  deletionRequestId: z.string().uuid(),
  status: z.enum(['completed', 'failed', 'skipped']),
});

export type PrivacyPurgePayload = z.infer<typeof privacyPurgePayloadSchema>;
export type PrivacyPurgeResult = z.infer<typeof privacyPurgeResultSchema>;
