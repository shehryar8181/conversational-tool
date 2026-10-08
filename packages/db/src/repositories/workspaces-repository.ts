import { and, eq, isNull } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { toWorkspaceSlug } from '../lib/slug.js';
import { utcNow } from '../lib/timestamps.js';
import { workspaces, type WorkspaceRow } from '../schema/workspaces.js';

type DbExecutor = AppDatabase | TransactionClient;

export interface CreateWorkspaceInput {
  name: string;
  type: 'PERSONAL' | 'TEAM';
  slug?: string;
  id?: string;
}

export interface UpdateWorkspaceInput {
  name?: string;
  slug?: string;
}

export class WorkspacesRepository {
  constructor(private readonly db: DbExecutor) {}

  async create(input: CreateWorkspaceInput): Promise<WorkspaceRow> {
    const now = utcNow();
    const slug = toWorkspaceSlug(input.slug ?? input.name);

    try {
      const [row] = await this.db
        .insert(workspaces)
        .values({
          id: input.id ?? createId(),
          name: input.name.trim(),
          slug,
          type: input.type,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        })
        .returning();

      if (!row) {
        throw new DatabaseError('UNKNOWN', 'Failed to create workspace.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async findActiveById(id: string): Promise<WorkspaceRow | null> {
    const [row] = await this.db
      .select()
      .from(workspaces)
      .where(and(eq(workspaces.id, id), isNull(workspaces.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async update(id: string, input: UpdateWorkspaceInput): Promise<WorkspaceRow> {
    const existing = await this.findActiveById(id);
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'Workspace not found.');
    }

    try {
      const [row] = await this.db
        .update(workspaces)
        .set({
          name: input.name === undefined ? existing.name : input.name.trim(),
          slug: input.slug === undefined ? existing.slug : toWorkspaceSlug(input.slug),
          updatedAt: utcNow(),
        })
        .where(and(eq(workspaces.id, id), isNull(workspaces.deletedAt)))
        .returning();

      if (!row) {
        throw new DatabaseError('NOT_FOUND', 'Workspace not found.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async softDelete(id: string): Promise<WorkspaceRow> {
    const existing = await this.findActiveById(id);
    if (!existing) {
      throw new DatabaseError('NOT_FOUND', 'Workspace not found.');
    }

    const now = utcNow();
    const [row] = await this.db
      .update(workspaces)
      .set({
        deletedAt: now,
        updatedAt: now,
      })
      .where(and(eq(workspaces.id, id), isNull(workspaces.deletedAt)))
      .returning();

    if (!row) {
      throw new DatabaseError('NOT_FOUND', 'Workspace not found.');
    }
    return row;
  }
}
