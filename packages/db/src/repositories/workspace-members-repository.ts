import { and, eq } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import { workspaceMembers, type WorkspaceMemberRow } from '../schema/workspace-members.js';

type DbExecutor = AppDatabase | TransactionClient;

export interface AddWorkspaceMemberInput {
  workspaceId: string;
  userId: string;
  role: 'OWNER' | 'MEMBER';
  id?: string;
}

export class WorkspaceMembersRepository {
  constructor(private readonly db: DbExecutor) {}

  async addMember(input: AddWorkspaceMemberInput): Promise<WorkspaceMemberRow> {
    const now = utcNow();

    try {
      const [row] = await this.db
        .insert(workspaceMembers)
        .values({
          id: input.id ?? createId(),
          workspaceId: input.workspaceId,
          userId: input.userId,
          role: input.role,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      if (!row) {
        throw new DatabaseError('UNKNOWN', 'Failed to create workspace membership.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async findMembership(workspaceId: string, userId: string): Promise<WorkspaceMemberRow | null> {
    const [row] = await this.db
      .select()
      .from(workspaceMembers)
      .where(
        and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
      )
      .limit(1);
    return row ?? null;
  }

  async listByWorkspace(workspaceId: string): Promise<WorkspaceMemberRow[]> {
    return this.db
      .select()
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, workspaceId));
  }

  async removeMembership(workspaceId: string, userId: string): Promise<void> {
    const existing = await this.findMembership(workspaceId, userId);
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'Workspace membership not found.');
    }

    await this.db
      .delete(workspaceMembers)
      .where(
        and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)),
      );
  }
}
