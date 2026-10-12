import { z } from 'zod';

/**
 * Generate a customer data export artifact (M50).
 * Payload is request ids only — never personal content.
 */
export const PRIVACY_EXPORT_JOB = 'privacy.export.generate' as const;

export const privacyExportPayloadSchema = z
  .object({
    exportRequestId: z.string().uuid(),
    userId: z.string().uuid(),
  })
  .strict();

export const privacyExportResultSchema = z.object({
  exportRequestId: z.string().uuid(),
  status: z.enum(['ready', 'failed', 'skipped']),
});

export type PrivacyExportPayload = z.infer<typeof privacyExportPayloadSchema>;
export type PrivacyExportResult = z.infer<typeof privacyExportResultSchema>;
