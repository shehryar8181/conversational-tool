import { z } from 'zod';

import { apiClient, type ApiClient } from '../../../lib/api/api-client';
import type { WorkspaceMembership } from '../types/workspace';

const membershipSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  type: z.enum(['PERSONAL', 'TEAM']),
  role: z.enum(['OWNER', 'MEMBER']),
  createdAt: z.string(),
});

export function createWorkspaceService(client: ApiClient = apiClient) {
  return {
    async listMemberships(signal?: AbortSignal): Promise<WorkspaceMembership[]> {
      const response = await client.get<{ data: { workspaces: unknown } }>('/me/workspaces', {
        signal,
      });
      return z.array(membershipSchema).parse(response.data.workspaces);
    },
  };
}

export const workspaceService = createWorkspaceService();
