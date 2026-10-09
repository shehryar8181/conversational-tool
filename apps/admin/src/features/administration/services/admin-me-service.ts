import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';

const adminMeSchema = z.object({
  data: z.object({
    user: z.object({
      id: z.string().uuid(),
      email: z.string().email(),
      displayName: z.string().nullable(),
    }),
    admin: z.object({
      role: z.enum(['SUPER_ADMIN', 'ADMIN', 'SUPPORT', 'ANALYST']),
      status: z.literal('ACTIVE'),
      permissions: z.array(z.string()),
    }),
  }),
});

export type AdminMeData = z.infer<typeof adminMeSchema>['data'];

export async function fetchAdminMe(
  client: ApiClient = apiClient,
  signal?: AbortSignal,
): Promise<AdminMeData> {
  const payload = await client.get<unknown>('/admin/me', { signal });
  const parsed = adminMeSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error('Invalid administrator identity response.');
  }
  return parsed.data.data;
}
