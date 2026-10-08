import { and, asc, eq, isNull } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { workspaceMembers } from '../schema/workspace-members.js';
import { workspaces } from '../schema/workspaces.js';

type DbExecutor = AppDatabase | TransactionClient;

export interface UserWorkspaceMembership {
  workspaceId: string;
  name: string;
  slug: string;
  type: 'PERSONAL' | 'TEAM';
  role: 'OWNER' | 'MEMBER';
  createdAt: Date;
}

const MEMBERSHIP_LIST_LIMIT = 100;

/**
 * List active workspaces for which the user has a membership.
 */
export async function listUserWorkspaceMemberships(
  db: DbExecutor,
  userId: string,
): Promise<UserWorkspaceMembership[]> {
  const rows = await db
    .select({
      workspaceId: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
      type: workspaces.type,
      role: workspaceMembers.role,
      createdAt: workspaces.createdAt,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(and(eq(workspaceMembers.userId, userId), isNull(workspaces.deletedAt)))
    .orderBy(asc(workspaces.createdAt))
    .limit(MEMBERSHIP_LIST_LIMIT);

  return rows;
}
