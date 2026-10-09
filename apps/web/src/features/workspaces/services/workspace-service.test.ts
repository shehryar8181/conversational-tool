import { describe, expect, it, vi } from 'vitest';

import { createWorkspaceService } from './workspace-service';

describe('workspace service', () => {
  it('lists memberships from /me/workspaces', async () => {
    const client = {
      get: vi.fn(async () => ({
        data: {
          workspaces: [
            {
              workspaceId: '11111111-1111-4111-8111-111111111111',
              name: 'Personal workspace',
              slug: 'personal-11111111-1111-4111-8111-111111111111',
              type: 'PERSONAL',
              role: 'OWNER',
              createdAt: new Date().toISOString(),
            },
          ],
        },
      })),
      patch: vi.fn(),
      post: vi.fn(),
      delete: vi.fn(),
      request: vi.fn(),
    };
    const service = createWorkspaceService(client as never);
    const rows = await service.listMemberships();
    expect(rows).toHaveLength(1);
    expect(client.get).toHaveBeenCalledWith('/me/workspaces', expect.any(Object));
  });
});
