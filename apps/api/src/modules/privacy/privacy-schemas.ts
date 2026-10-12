import { z } from 'zod';

export const requestPrivacyExportSchema = z
  .object({
    confirm: z.literal(true),
  })
  .strict();

export const requestPrivacyDeletionSchema = z
  .object({
    confirmPhrase: z.literal('DELETE'),
    emailConfirmation: z.string().email().max(320),
  })
  .strict();

export type RequestPrivacyExportInput = z.infer<typeof requestPrivacyExportSchema>;
export type RequestPrivacyDeletionInput = z.infer<typeof requestPrivacyDeletionSchema>;

export interface PrivacyExportStatusResponse {
  readonly id: string;
  readonly status: string;
  readonly schemaVersion: string;
  readonly cutoffAt: string;
  readonly categories: Record<string, string>;
  readonly artifactBytes: number | null;
  readonly expiresAt: string | null;
  readonly errorCode: string | null;
  readonly createdAt: string;
  readonly completedAt: string | null;
  readonly downloadAvailable: boolean;
}

export interface PrivacyDeletionStatusResponse {
  readonly id: string;
  readonly status: string;
  readonly phase: string;
  readonly phases: Record<string, string>;
  readonly errorCode: string | null;
  readonly createdAt: string;
  readonly completedAt: string | null;
}

export interface PrivacyOverviewResponse {
  readonly categories: readonly {
    readonly id: string;
    readonly description: string;
    readonly export: string;
    readonly deletion: string;
    readonly notes: string;
  }[];
  readonly limitations: readonly string[];
}
