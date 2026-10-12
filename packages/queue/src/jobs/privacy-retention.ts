import { z } from 'zod';

/**
 * Bounded privacy retention cleanup (M50).
 * No personal payload — worker reads expiry predicates from the database.
 */
export const PRIVACY_RETENTION_JOB = 'privacy.retention.cleanup' as const;

export const privacyRetentionPayloadSchema = z.object({}).strict();

export const privacyRetentionResultSchema = z.object({
  verificationsDeleted: z.number().int().nonnegative(),
  exportsExpired: z.number().int().nonnegative(),
  resumeImportsCleared: z.number().int().nonnegative(),
  productAnalyticsDeleted: z.number().int().nonnegative(),
});

export type PrivacyRetentionPayload = z.infer<typeof privacyRetentionPayloadSchema>;
export type PrivacyRetentionResult = z.infer<typeof privacyRetentionResultSchema>;
