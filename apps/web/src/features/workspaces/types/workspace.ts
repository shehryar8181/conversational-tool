export interface WorkspaceMembership {
  workspaceId: string;
  name: string;
  slug: string;
  type: 'PERSONAL' | 'TEAM';
  role: 'OWNER' | 'MEMBER';
  createdAt: string;
}
