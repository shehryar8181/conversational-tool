import type { AppDatabase } from '../client/connection.js';
import { withTransaction } from '../client/transaction.js';
import { DatabaseError } from '../errors/database-error.js';
import { toWorkspaceSlug } from '../lib/slug.js';
import type { WorkspaceMemberRow } from '../schema/workspace-members.js';
import type { WorkspaceRow } from '../schema/workspaces.js';
import { UsersRepository } from './users-repository.js';
import { WorkspaceMembersRepository } from './workspace-members-repository.js';
import { WorkspacesRepository } from './workspaces-repository.js';

export interface PersonalWorkspaceResult {
  workspace: WorkspaceRow;
  membership: WorkspaceMemberRow;
}

const DEFAULT_PERSONAL_WORKSPACE_NAME = 'Personal workspace';
const MAX_PROVISION_ATTEMPTS = 5;

function personalWorkspaceSlug(userId: string): string {
  // Deterministic, URL-safe, no email leakage. UUID keeps collisions impossible under uniqueness.
  return toWorkspaceSlug(`personal-${userId}`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Idempotent personal-workspace provisioning.
 *
 * Invariant: every eligible active user has exactly one PERSONAL workspace with
 * personal_owner_user_id set and an OWNER membership.
 *
 * Safe under concurrent callers via the partial unique index on personal_owner_user_id.
 */
export async function ensurePersonalWorkspaceForUser(
  db: AppDatabase,
  userId: string,
): Promise<PersonalWorkspaceResult> {
  const usersRepository = new UsersRepository(db);
  const user = await usersRepository.findActiveById(userId);
  if (!user) {
    throw new DatabaseError('NOT_FOUND', 'User not found.');
  }
  if (user.status !== 'ACTIVE') {
    throw new DatabaseError(
      'CONSTRAINT_VIOLATION',
      'User is not eligible for workspace provisioning.',
    );
  }

  for (let attempt = 0; attempt < MAX_PROVISION_ATTEMPTS; attempt += 1) {
    const existing = await resolveExistingPersonalWorkspace(db, userId);
    if (existing) {
      return existing;
    }

    try {
      return await withTransaction(db, async (tx) => {
        const workspacesRepository = new WorkspacesRepository(tx);
        const membersRepository = new WorkspaceMembersRepository(tx);

        // Re-check inside the transaction to reduce duplicate create races.
        const raced = await workspacesRepository.findActivePersonalByOwner(userId);
        if (raced) {
          const membership = await membersRepository.findMembership(raced.id, userId);
          if (!membership || membership.role !== 'OWNER') {
            throw new DatabaseError(
              'CONSTRAINT_VIOLATION',
              'Personal workspace ownership data is inconsistent.',
            );
          }
          return { workspace: raced, membership };
        }

        const workspace = await workspacesRepository.create({
          name: DEFAULT_PERSONAL_WORKSPACE_NAME,
          type: 'PERSONAL',
          slug: personalWorkspaceSlug(userId),
          personalOwnerUserId: userId,
        });

        const membership = await membersRepository.addMember({
          workspaceId: workspace.id,
          userId,
          role: 'OWNER',
        });

        return { workspace, membership };
      });
    } catch (error) {
      if (error instanceof DatabaseError && error.code === 'CONSTRAINT_VIOLATION') {
        // Concurrent winner may not be visible yet under READ COMMITTED — retry briefly.
        const recovered = await resolveExistingPersonalWorkspace(db, userId);
        if (recovered) {
          return recovered;
        }
        await sleep(10 * (attempt + 1));
        continue;
      }
      throw error;
    }
  }

  const finalAttempt = await resolveExistingPersonalWorkspace(db, userId);
  if (finalAttempt) {
    return finalAttempt;
  }

  throw new DatabaseError(
    'TRANSACTION_FAILURE',
    'Unable to provision a personal workspace after concurrent retries.',
  );
}

async function resolveExistingPersonalWorkspace(
  db: AppDatabase,
  userId: string,
): Promise<PersonalWorkspaceResult | null> {
  const workspacesRepository = new WorkspacesRepository(db);
  const membersRepository = new WorkspaceMembersRepository(db);

  const workspace = await workspacesRepository.findActivePersonalByOwner(userId);
  if (!workspace) {
    return null;
  }

  let membership = await membersRepository.findMembership(workspace.id, userId);
  if (!membership) {
    // Repair missing OWNER membership for an owned personal workspace.
    try {
      membership = await membersRepository.addMember({
        workspaceId: workspace.id,
        userId,
        role: 'OWNER',
      });
    } catch (error) {
      if (error instanceof DatabaseError && error.code === 'CONSTRAINT_VIOLATION') {
        membership = await membersRepository.findMembership(workspace.id, userId);
      } else {
        throw error;
      }
    }
  }

  if (!membership || membership.role !== 'OWNER') {
    throw new DatabaseError(
      'CONSTRAINT_VIOLATION',
      'Personal workspace ownership data is inconsistent.',
    );
  }

  return { workspace, membership };
}
