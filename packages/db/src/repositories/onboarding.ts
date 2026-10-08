import type { AppDatabase } from '../client/connection.js';
import { withTransaction } from '../client/transaction.js';
import { toWorkspaceSlug } from '../lib/slug.js';
import type { UserRow } from '../schema/users.js';
import type { WorkspaceMemberRow } from '../schema/workspace-members.js';
import type { WorkspaceRow } from '../schema/workspaces.js';
import { UsersRepository, type CreateUserInput } from './users-repository.js';
import { WorkspaceMembersRepository } from './workspace-members-repository.js';
import { WorkspacesRepository } from './workspaces-repository.js';

export interface CreateUserWithPersonalWorkspaceInput {
  user: CreateUserInput;
  workspaceName?: string;
}

export interface CreateUserWithPersonalWorkspaceResult {
  user: UserRow;
  workspace: WorkspaceRow;
  membership: WorkspaceMemberRow;
}

/**
 * Create a user with a personal workspace + OWNER membership in one transaction.
 * Prefer {@link ensurePersonalWorkspaceForUser} for auth-lifecycle provisioning of existing users.
 */
export async function createUserWithPersonalWorkspace(
  db: AppDatabase,
  input: CreateUserWithPersonalWorkspaceInput,
): Promise<CreateUserWithPersonalWorkspaceResult> {
  return withTransaction(db, async (tx) => {
    const usersRepository = new UsersRepository(tx);
    const workspacesRepository = new WorkspacesRepository(tx);
    const membersRepository = new WorkspaceMembersRepository(tx);

    const user = await usersRepository.create(input.user);
    const workspaceName = input.workspaceName ?? 'Personal workspace';
    const workspace = await workspacesRepository.create({
      name: workspaceName,
      type: 'PERSONAL',
      slug: `${toWorkspaceSlug(workspaceName)}-${user.id.slice(0, 8)}`,
      personalOwnerUserId: user.id,
    });
    const membership = await membersRepository.addMember({
      workspaceId: workspace.id,
      userId: user.id,
      role: 'OWNER',
    });

    return { user, workspace, membership };
  });
}
