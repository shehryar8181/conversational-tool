import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

interface Envelope<T> {
  data: T;
}

const categorySchema = z.object({
  id: z.string(),
  description: z.string(),
  export: z.string(),
  deletion: z.string(),
  notes: z.string(),
});

const overviewSchema = z.object({
  categories: z.array(categorySchema),
  limitations: z.array(z.string()),
});

const exportStatusSchema = z
  .object({
    id: z.string().uuid(),
    status: z.string(),
    schemaVersion: z.string(),
    cutoffAt: z.string(),
    categories: z.record(z.string(), z.string()),
    artifactBytes: z.number().nullable(),
    expiresAt: z.string().nullable(),
    errorCode: z.string().nullable(),
    createdAt: z.string(),
    completedAt: z.string().nullable(),
    downloadAvailable: z.boolean(),
  })
  .nullable();

const deletionStatusSchema = z
  .object({
    id: z.string().uuid(),
    status: z.string(),
    phase: z.string(),
    phases: z.record(z.string(), z.string()),
    errorCode: z.string().nullable(),
    createdAt: z.string(),
    completedAt: z.string().nullable(),
  })
  .nullable();

export type PrivacyOverview = z.infer<typeof overviewSchema>;
export type PrivacyExportStatus = NonNullable<z.infer<typeof exportStatusSchema>>;
export type PrivacyDeletionStatus = NonNullable<z.infer<typeof deletionStatusSchema>>;

export function createPrivacyService(client: ApiClient = apiClient) {
  return {
    async getOverview(signal?: AbortSignal): Promise<PrivacyOverview> {
      const response = await client.get<Envelope<unknown>>('/me/privacy', { signal });
      return overviewSchema.parse(response.data);
    },

    async getExportStatus(signal?: AbortSignal): Promise<PrivacyExportStatus | null> {
      const response = await client.get<Envelope<unknown>>('/me/privacy/export', { signal });
      return exportStatusSchema.parse(response.data);
    },

    async requestExport(signal?: AbortSignal): Promise<PrivacyExportStatus> {
      const response = await client.post<Envelope<unknown>>(
        '/me/privacy/export',
        { confirm: true },
        { signal },
      );
      const parsed = exportStatusSchema.parse(response.data);
      if (!parsed) {
        throw new Error('Export request returned empty status.');
      }
      return parsed;
    },

    async downloadExport(exportId: string, signal?: AbortSignal): Promise<Blob> {
      return client.getBlob(`/me/privacy/export/${exportId}/download`, { signal });
    },

    async getDeletionStatus(signal?: AbortSignal): Promise<PrivacyDeletionStatus | null> {
      const response = await client.get<Envelope<unknown>>('/me/privacy/deletion', { signal });
      return deletionStatusSchema.parse(response.data);
    },

    async requestDeletion(
      input: { emailConfirmation: string; confirmPhrase: 'DELETE' },
      signal?: AbortSignal,
    ): Promise<PrivacyDeletionStatus> {
      const response = await client.post<Envelope<unknown>>('/me/privacy/deletion', input, {
        signal,
      });
      const parsed = deletionStatusSchema.parse(response.data);
      if (!parsed) {
        throw new Error('Deletion request returned empty status.');
      }
      return parsed;
    },
  };
}

export const privacyService = createPrivacyService();
