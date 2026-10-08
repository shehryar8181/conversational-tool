import { z } from 'zod';

export const workspaceMembershipResponseSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  type: z.enum(['PERSONAL', 'TEAM']),
  role: z.enum(['OWNER', 'MEMBER']),
  createdAt: z.string().datetime(),
});

export type WorkspaceMembershipResponse = z.infer<typeof workspaceMembershipResponseSchema>;
