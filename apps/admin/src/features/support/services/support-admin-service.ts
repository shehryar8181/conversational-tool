import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

const diagnosticsSchema = z.object({
  data: z.object({
    account: z.object({
      id: z.string().uuid(),
      email: z.string(),
      displayName: z.string().nullable(),
      emailVerified: z.boolean(),
      status: z.enum(['ACTIVE', 'DISABLED']),
      createdAt: z.string(),
      updatedAt: z.string(),
      avatarUrl: z.string().nullable().optional(),
    }),
    sessions: z.array(
      z.object({
        id: z.string(),
        createdAt: z.string(),
        updatedAt: z.string(),
        expiresAt: z.string(),
        ipAddress: z.string().nullable().optional(),
        userAgent: z.string().nullable().optional(),
      }),
    ),
    devices: z
      .array(
        z.object({
          id: z.string(),
          name: z.string().nullable().optional(),
          platform: z.string().nullable().optional(),
          appVersion: z.string().nullable().optional(),
          createdAt: z.string(),
          updatedAt: z.string(),
          lastSeenAt: z.string().nullable(),
          revokedAt: z.string().nullable(),
        }),
      )
      .nullable(),
    usage: z
      .object({
        from: z.string(),
        to: z.string(),
        summary: z.record(z.string(), z.unknown()),
      })
      .nullable(),
    recentSecurityEvents: z.array(
      z.object({
        id: z.string().uuid(),
        createdAt: z.string(),
        action: z.string(),
        outcome: z.string(),
        actorUserId: z.string().nullable(),
        metadata: z.record(z.string(), z.unknown()),
      }),
    ),
    explanations: z.array(z.string()),
    limitations: z.array(z.string()),
  }),
});

export type SupportDiagnostics = z.infer<typeof diagnosticsSchema>['data'];

export async function fetchSupportDiagnostics(
  userId: string,
  signal?: AbortSignal,
  client: ApiClient = apiClient,
): Promise<SupportDiagnostics> {
  const payload = await client.get<unknown>(
    `/admin/support/users/${encodeURIComponent(userId)}`,
    { signal },
  );
  const parsed = diagnosticsSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error('Invalid support diagnostics response.');
  }
  return parsed.data.data;
}
