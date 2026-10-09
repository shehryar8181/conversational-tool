import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';
import type { AccountSession } from '../types/session';

const sessionSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string(),
  updatedAt: z.string(),
  expiresAt: z.string(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  isCurrent: z.boolean(),
});

export function createSessionService(client: ApiClient = apiClient) {
  return {
    async list(signal?: AbortSignal): Promise<AccountSession[]> {
      const response = await client.get<{ data: { sessions: unknown } }>('/me/sessions', {
        signal,
      });
      return z.array(sessionSchema).parse(response.data.sessions);
    },

    async revoke(
      sessionId: string,
      signal?: AbortSignal,
    ): Promise<{ revoked: boolean; wasCurrent: boolean }> {
      const response = await client.delete<{ data: { revoked: boolean; wasCurrent: boolean } }>(
        `/me/sessions/${sessionId}`,
        { signal },
      );
      return response.data;
    },

    async revokeOthers(signal?: AbortSignal): Promise<{ status: boolean }> {
      const response = await client.post<{ data: { status: boolean } }>(
        '/me/sessions/revoke-others',
        undefined,
        { signal },
      );
      return response.data;
    },
  };
}

export const sessionService = createSessionService();
