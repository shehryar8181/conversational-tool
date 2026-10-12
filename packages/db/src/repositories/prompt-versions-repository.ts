import { and, desc, eq, max } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { withTransaction } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import {
  promptActiveVersions,
  promptVersions,
  type PromptVersionRow,
} from '../schema/prompt-versions.js';

type DbExecutor = AppDatabase | TransactionClient;

export interface CreatePromptDraftInput {
  readonly promptKey: string;
  readonly content: string;
  readonly actorUserId: string;
  /** When set, creates the next version after this base; otherwise next after max. */
  readonly expectedDraftVersionNumber?: number;
}

export class PromptVersionsRepository {
  constructor(private readonly db: DbExecutor) {}

  async listVersions(promptKey: string, limit = 50): Promise<readonly PromptVersionRow[]> {
    try {
      return await this.db
        .select()
        .from(promptVersions)
        .where(eq(promptVersions.promptKey, promptKey))
        .orderBy(desc(promptVersions.versionNumber))
        .limit(Math.min(Math.max(limit, 1), 100));
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async findById(versionId: string): Promise<PromptVersionRow | null> {
    try {
      const rows = await this.db
        .select()
        .from(promptVersions)
        .where(eq(promptVersions.id, versionId))
        .limit(1);
      return rows[0] ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async findDraft(promptKey: string): Promise<PromptVersionRow | null> {
    try {
      const rows = await this.db
        .select()
        .from(promptVersions)
        .where(and(eq(promptVersions.promptKey, promptKey), eq(promptVersions.status, 'draft')))
        .orderBy(desc(promptVersions.versionNumber))
        .limit(1);
      return rows[0] ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async listActiveOverrides(): Promise<
    ReadonlyArray<{
      readonly promptKey: string;
      readonly versionId: string;
      readonly versionNumber: number;
      readonly content: string;
    }>
  > {
    try {
      const rows = await this.db
        .select({
          promptKey: promptActiveVersions.promptKey,
          versionId: promptVersions.id,
          versionNumber: promptVersions.versionNumber,
          content: promptVersions.content,
          status: promptVersions.status,
        })
        .from(promptActiveVersions)
        .innerJoin(promptVersions, eq(promptActiveVersions.versionId, promptVersions.id));
      return rows
        .filter((row) => row.status === 'published')
        .map((row) => ({
          promptKey: row.promptKey,
          versionId: row.versionId,
          versionNumber: row.versionNumber,
          content: row.content,
        }));
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async upsertDraft(input: CreatePromptDraftInput): Promise<PromptVersionRow> {
    const now = utcNow();
    try {
      const existing = await this.findDraft(input.promptKey);
      if (existing) {
        if (existing.status !== 'draft') {
          throw new DatabaseError('CONSTRAINT_VIOLATION', 'Cannot edit a published prompt version.');
        }
        const updated = await this.db
          .update(promptVersions)
          .set({
            content: input.content,
            updatedAt: now,
            createdByUserId: input.actorUserId,
          })
          .where(and(eq(promptVersions.id, existing.id), eq(promptVersions.status, 'draft')))
          .returning();
        const row = updated[0];
        if (!row) {
          throw new DatabaseError('CONSTRAINT_VIOLATION', 'Draft was modified concurrently.');
        }
        return row;
      }

      const maxRows = await this.db
        .select({ value: max(promptVersions.versionNumber) })
        .from(promptVersions)
        .where(eq(promptVersions.promptKey, input.promptKey));
      const nextNumber = (maxRows[0]?.value ?? 0) + 1;
      const inserted = await this.db
        .insert(promptVersions)
        .values({
          id: createId(),
          promptKey: input.promptKey,
          versionNumber: nextNumber,
          status: 'draft',
          content: input.content,
          createdByUserId: input.actorUserId,
          publishedByUserId: null,
          createdAt: now,
          updatedAt: now,
          publishedAt: null,
        })
        .returning();
      const row = inserted[0];
      if (!row) {
        throw new DatabaseError('UNKNOWN', 'Failed to create prompt draft.');
      }
      return row;
    } catch (error) {
      if (error instanceof DatabaseError) {
        throw error;
      }
      throw mapDatabaseError(error);
    }
  }

  async publishVersion(options: {
    readonly versionId: string;
    readonly actorUserId: string;
    readonly db?: AppDatabase;
  }): Promise<PromptVersionRow> {
    const db = options.db ?? (this.db as AppDatabase);
    const now = utcNow();
    return withTransaction(db, async (tx) => {
      const repo = new PromptVersionsRepository(tx);
      const version = await repo.findById(options.versionId);
      if (!version) {
        throw new DatabaseError('NOT_FOUND', 'Prompt version not found.');
      }
      if (version.status === 'published') {
        // Idempotent re-publish of the same version: ensure it is active.
        await tx
          .insert(promptActiveVersions)
          .values({
            promptKey: version.promptKey,
            versionId: version.id,
            updatedAt: now,
            updatedByUserId: options.actorUserId,
          })
          .onConflictDoUpdate({
            target: promptActiveVersions.promptKey,
            set: {
              versionId: version.id,
              updatedAt: now,
              updatedByUserId: options.actorUserId,
            },
          });
        return version;
      }
      if (version.status !== 'draft') {
        throw new DatabaseError('CONSTRAINT_VIOLATION', 'Only draft versions can be published.');
      }

      const published = await tx
        .update(promptVersions)
        .set({
          status: 'published',
          publishedAt: now,
          publishedByUserId: options.actorUserId,
          updatedAt: now,
        })
        .where(and(eq(promptVersions.id, version.id), eq(promptVersions.status, 'draft')))
        .returning();
      const row = published[0];
      if (!row) {
        throw new DatabaseError('CONSTRAINT_VIOLATION', 'Prompt draft was already published.');
      }

      await tx
        .insert(promptActiveVersions)
        .values({
          promptKey: row.promptKey,
          versionId: row.id,
          updatedAt: now,
          updatedByUserId: options.actorUserId,
        })
        .onConflictDoUpdate({
          target: promptActiveVersions.promptKey,
          set: {
            versionId: row.id,
            updatedAt: now,
            updatedByUserId: options.actorUserId,
          },
        });

      return row;
    });
  }

  async activatePublishedVersion(options: {
    readonly versionId: string;
    readonly actorUserId: string;
    readonly db?: AppDatabase;
  }): Promise<PromptVersionRow> {
    const db = options.db ?? (this.db as AppDatabase);
    const now = utcNow();
    return withTransaction(db, async (tx) => {
      const repo = new PromptVersionsRepository(tx);
      const version = await repo.findById(options.versionId);
      if (!version || version.status !== 'published') {
        throw new DatabaseError('CONSTRAINT_VIOLATION', 'Only published versions can be activated.');
      }
      await tx
        .insert(promptActiveVersions)
        .values({
          promptKey: version.promptKey,
          versionId: version.id,
          updatedAt: now,
          updatedByUserId: options.actorUserId,
        })
        .onConflictDoUpdate({
          target: promptActiveVersions.promptKey,
          set: {
            versionId: version.id,
            updatedAt: now,
            updatedByUserId: options.actorUserId,
          },
        });
      return version;
    });
  }

  async clearActiveOverride(options: {
    readonly promptKey: string;
    readonly db?: AppDatabase;
  }): Promise<void> {
    const db = options.db ?? (this.db as AppDatabase);
    try {
      await db
        .delete(promptActiveVersions)
        .where(eq(promptActiveVersions.promptKey, options.promptKey));
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}
