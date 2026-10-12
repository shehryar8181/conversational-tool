import { and, desc, eq, inArray, lt } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import {
  resumeImports,
  type ResumeImportRow,
  type ResumeImportStatus,
  type ResumeStructuredDraft,
} from '../schema/resume-imports.js';

type DbExecutor = AppDatabase | TransactionClient;

const ACTIVE_STATUSES: readonly ResumeImportStatus[] = ['extracted', 'analyzed', 'failed'];

export interface CreateResumeImportInput {
  readonly userId: string;
  readonly originalFilename: string;
  readonly contentType: string;
  readonly byteSize: number;
  readonly extractedText: string;
  readonly expiresAt: Date;
  readonly status?: ResumeImportStatus;
  readonly failureCode?: string | null;
  readonly failureMessage?: string | null;
}

export class ResumeImportRepository {
  constructor(private readonly db: DbExecutor) {}

  async findByOwnerAndId(userId: string, importId: string): Promise<ResumeImportRow | null> {
    const [row] = await this.db
      .select()
      .from(resumeImports)
      .where(and(eq(resumeImports.userId, userId), eq(resumeImports.id, importId)))
      .limit(1);
    return row ?? null;
  }

  async findLatestActiveForOwner(userId: string): Promise<ResumeImportRow | null> {
    const [row] = await this.db
      .select()
      .from(resumeImports)
      .where(and(eq(resumeImports.userId, userId), inArray(resumeImports.status, [...ACTIVE_STATUSES])))
      .orderBy(desc(resumeImports.updatedAt))
      .limit(1);
    return row ?? null;
  }

  async createExtracted(input: CreateResumeImportInput): Promise<ResumeImportRow> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .insert(resumeImports)
        .values({
          id: createId(),
          userId: input.userId,
          status: input.status ?? 'extracted',
          originalFilename: input.originalFilename,
          contentType: input.contentType,
          byteSize: input.byteSize,
          extractedText: input.extractedText,
          extractedTextLength: input.extractedText.length,
          structuredDraft: null,
          failureCode: input.failureCode ?? null,
          failureMessage: input.failureMessage ?? null,
          aiConsentAt: null,
          analyzedAt: null,
          savedAt: null,
          discardedAt: null,
          expiresAt: input.expiresAt,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!row) {
        throw new DatabaseError('UNKNOWN', 'Failed to create resume import.');
      }
      return row;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async markAnalyzed(
    userId: string,
    importId: string,
    draft: ResumeStructuredDraft,
    aiConsentAt: Date,
  ): Promise<ResumeImportRow | null> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(resumeImports)
        .set({
          status: 'analyzed',
          structuredDraft: draft,
          aiConsentAt,
          analyzedAt: now,
          failureCode: null,
          failureMessage: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(resumeImports.userId, userId),
            eq(resumeImports.id, importId),
            inArray(resumeImports.status, ['extracted', 'analyzed', 'failed']),
          ),
        )
        .returning();
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async updateDraft(
    userId: string,
    importId: string,
    draft: ResumeStructuredDraft,
  ): Promise<ResumeImportRow | null> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(resumeImports)
        .set({
          structuredDraft: draft,
          updatedAt: now,
        })
        .where(
          and(
            eq(resumeImports.userId, userId),
            eq(resumeImports.id, importId),
            eq(resumeImports.status, 'analyzed'),
          ),
        )
        .returning();
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async markFailed(
    userId: string,
    importId: string,
    failureCode: string,
    failureMessage: string,
  ): Promise<ResumeImportRow | null> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(resumeImports)
        .set({
          status: 'failed',
          failureCode,
          failureMessage,
          updatedAt: now,
        })
        .where(and(eq(resumeImports.userId, userId), eq(resumeImports.id, importId)))
        .returning();
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async markSaved(userId: string, importId: string): Promise<ResumeImportRow | null> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(resumeImports)
        .set({
          status: 'saved',
          extractedText: null,
          savedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(resumeImports.userId, userId),
            eq(resumeImports.id, importId),
            eq(resumeImports.status, 'analyzed'),
          ),
        )
        .returning();
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async discard(userId: string, importId: string): Promise<ResumeImportRow | null> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(resumeImports)
        .set({
          status: 'discarded',
          extractedText: null,
          structuredDraft: null,
          discardedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(resumeImports.userId, userId),
            eq(resumeImports.id, importId),
            inArray(resumeImports.status, ['extracted', 'analyzed', 'failed']),
          ),
        )
        .returning();
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  /** Clear expired pending imports (text + drafts). Safe to call opportunistically. */
  async expireStaleForOwner(userId: string): Promise<number> {
    const now = utcNow();
    try {
      const updated = await this.db
        .update(resumeImports)
        .set({
          status: 'discarded',
          extractedText: null,
          structuredDraft: null,
          discardedAt: now,
          updatedAt: now,
          failureCode: 'expired',
          failureMessage: 'Import expired before confirmation.',
        })
        .where(
          and(
            eq(resumeImports.userId, userId),
            inArray(resumeImports.status, [...ACTIVE_STATUSES]),
            lt(resumeImports.expiresAt, now),
          ),
        )
        .returning({ id: resumeImports.id });
      return updated.length;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}
