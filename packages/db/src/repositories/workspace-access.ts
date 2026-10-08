import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError } from '../errors/database-error.js';
import type { WorkspaceMemberRow } from '../schema/workspace-members.js';
import type { WorkspaceRow } from '../schema/workspaces.js';
import { UsersRepository } from './users-repository.js';
import { WorkspaceMembersRepository } from './workspace-members-repository.js';
import { WorkspacesRepository } from './workspaces-repository.js';

type DbExecutor = AppDatabase | TransactionClient;

export interface WorkspaceMembershipContext {
  workspace: WorkspaceRow;
  membership: WorkspaceMemberRow;
}

/**
 * Load membership for an active workspace and active user.
 * Returns null when the workspace or membership is unavailable (safe not-found).
 */
export async function getWorkspaceMembership(
  db: DbExecutor,
  userId: string,
  workspaceId: string,
): Promise<WorkspaceMembershipContext | null> {
  const usersRepository = new UsersRepository(db);
  const user = await usersRepository.findActiveById(userId);
  if (!user || user.status !== 'ACTIVE') {
    return null;
  }

  const workspacesRepository = new WorkspacesRepository(db);
  const workspace = await workspacesRepository.findActiveById(workspaceId);
  if (!workspace) {
    return null;
  }

  const membersRepository = new WorkspaceMembersRepository(db);
  const membership = await membersRepository.findMembership(workspaceId, userId);
  if (!membership) {
    return null;
  }

  return { workspace, membership };
}

/**
 * Require membership for workspace-scoped operations.
 * Unknown and unauthorized references share the same not-found error.
 */
export async function requireWorkspaceMembership(
  db: DbExecutor,
  userId: string,
  workspaceId: string,
): Promise<WorkspaceMembershipContext> {
  const context = await getWorkspaceMembership(db, userId, workspaceId);
  if (!context) {
    throw new DatabaseError('NOT_FOUND', 'Workspace not found.');
  }
  return context;
}
