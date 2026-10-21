import { and, desc, eq, inArray, isNotNull, lt, sql } from 'drizzle-orm';

import type { AppDatabase } from '../client/index.js';
import { mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import {
  privacyDeletionRequests,
  privacyExportRequests,
  type PrivacyDeletionRequestRow,
  type PrivacyExportRequestRow,
} from '../schema/privacy-requests.js';

export type PrivacyExportStatus =
  | 'requested'
  | 'processing'
  | 'ready'
  | 'failed'
  | 'expired';

export type PrivacyDeletionStatus = 'requested' | 'processing' | 'completed' | 'failed';

const EXPORT_SCHEMA_VERSION = '1';
const EXPORT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ARTIFACT_BYTES = 2 * 1024 * 1024;

export class PrivacyRequestsRepository {
  constructor(private readonly db: AppDatabase) {}

  async findActiveExportForUser(userId: string): Promise<PrivacyExportRequestRow | null> {
    const [row] = await this.db
      .select()
      .from(privacyExportRequests)
      .where(
        and(
          eq(privacyExportRequests.userId, userId),
          inArray(privacyExportRequests.status, ['requested', 'processing', 'ready']),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async getExportForUser(
    userId: string,
    exportId: string,
  ): Promise<PrivacyExportRequestRow | null> {
    const [row] = await this.db
      .select()
      .from(privacyExportRequests)
      .where(
        and(eq(privacyExportRequests.id, exportId), eq(privacyExportRequests.userId, userId)),
      )
      .limit(1);
    return row ?? null;
  }

  async getExportById(exportId: string): Promise<PrivacyExportRequestRow | null> {
    const [row] = await this.db
      .select()
      .from(privacyExportRequests)
      .where(eq(privacyExportRequests.id, exportId))
      .limit(1);
    return row ?? null;
  }

  async createExportRequest(userId: string): Promise<PrivacyExportRequestRow> {
    const now = utcNow();
    const [row] = await this.db
      .insert(privacyExportRequests)
      .values({
        id: createId(),
        userId,
        status: 'requested',
        schemaVersion: EXPORT_SCHEMA_VERSION,
        cutoffAt: now,
        categoriesJson: {},
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    if (!row) {
      throw mapDatabaseError(new Error('Failed to create export request.'));
    }
    return row;
  }

  async markExportProcessing(id: string): Promise<PrivacyExportRequestRow | null> {
    const now = utcNow();
    const [row] = await this.db
      .update(privacyExportRequests)
      .set({ status: 'processing', updatedAt: now })
      .where(and(eq(privacyExportRequests.id, id), eq(privacyExportRequests.status, 'requested')))
      .returning();
    return row ?? null;
  }

  async markExportReady(
    id: string,
    input: {
      artifactJson: string;
      categoriesJson: Record<string, string>;
    },
  ): Promise<PrivacyExportRequestRow | null> {
    const bytes = Buffer.byteLength(input.artifactJson, 'utf8');
    if (bytes > MAX_ARTIFACT_BYTES) {
      return this.markExportFailed(id, 'PAYLOAD_TOO_LARGE', 'Export exceeds the maximum size.');
    }
    const now = utcNow();
    const [row] = await this.db
      .update(privacyExportRequests)
      .set({
        status: 'ready',
        artifactJson: input.artifactJson,
        artifactBytes: bytes,
        categoriesJson: input.categoriesJson,
        expiresAt: new Date(now.getTime() + EXPORT_TTL_MS),
        completedAt: now,
        updatedAt: now,
        errorCode: null,
        errorMessage: null,
      })
      // Only complete an in-flight export — never resurrect failed/expired/ready rows.
      .where(
        and(eq(privacyExportRequests.id, id), eq(privacyExportRequests.status, 'processing')),
      )
      .returning();
    return row ?? null;
  }

  async markExportFailed(
    id: string,
    errorCode: string,
    errorMessage: string,
  ): Promise<PrivacyExportRequestRow | null> {
    const now = utcNow();
    const [row] = await this.db
      .update(privacyExportRequests)
      .set({
        status: 'failed',
        artifactJson: null,
        artifactBytes: null,
        errorCode,
        errorMessage: errorMessage.slice(0, 500),
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(privacyExportRequests.id, id))
      .returning();
    return row ?? null;
  }

  async expireReadyExports(now = utcNow()): Promise<number> {
    const result = await this.db
      .update(privacyExportRequests)
      .set({
        status: 'expired',
        artifactJson: null,
        artifactBytes: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(privacyExportRequests.status, 'ready'),
          isNotNull(privacyExportRequests.expiresAt),
          lt(privacyExportRequests.expiresAt, now),
        ),
      )
      .returning({ id: privacyExportRequests.id });
    return result.length;
  }

  async invalidateExportsForUser(userId: string): Promise<number> {
    const now = utcNow();
    const result = await this.db
      .update(privacyExportRequests)
      .set({
        status: 'expired',
        artifactJson: null,
        artifactBytes: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(privacyExportRequests.userId, userId),
          inArray(privacyExportRequests.status, ['requested', 'processing', 'ready']),
        ),
      )
      .returning({ id: privacyExportRequests.id });
    return result.length;
  }

  async findActiveDeletionForUser(userId: string): Promise<PrivacyDeletionRequestRow | null> {
    const [row] = await this.db
      .select()
      .from(privacyDeletionRequests)
      .where(
        and(
          eq(privacyDeletionRequests.userId, userId),
          inArray(privacyDeletionRequests.status, ['requested', 'processing']),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async getDeletionForUser(
    userId: string,
    deletionId: string,
  ): Promise<PrivacyDeletionRequestRow | null> {
    const [row] = await this.db
      .select()
      .from(privacyDeletionRequests)
      .where(
        and(
          eq(privacyDeletionRequests.id, deletionId),
          eq(privacyDeletionRequests.userId, userId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async getDeletionById(deletionId: string): Promise<PrivacyDeletionRequestRow | null> {
    const [row] = await this.db
      .select()
      .from(privacyDeletionRequests)
      .where(eq(privacyDeletionRequests.id, deletionId))
      .limit(1);
    return row ?? null;
  }

  async getLatestDeletionForUser(userId: string): Promise<PrivacyDeletionRequestRow | null> {
    const [row] = await this.db
      .select()
      .from(privacyDeletionRequests)
      .where(eq(privacyDeletionRequests.userId, userId))
      .orderBy(desc(privacyDeletionRequests.createdAt))
      .limit(1);
    return row ?? null;
  }

  async createDeletionRequest(userId: string): Promise<PrivacyDeletionRequestRow> {
    const now = utcNow();
    const [row] = await this.db
      .insert(privacyDeletionRequests)
      .values({
        id: createId(),
        userId,
        status: 'requested',
        phase: 'requested',
        phasesJson: {},
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    if (!row) {
      throw mapDatabaseError(new Error('Failed to create deletion request.'));
    }
    return row;
  }

  async markDeletionProcessing(id: string): Promise<PrivacyDeletionRequestRow | null> {
    const now = utcNow();
    const [row] = await this.db
      .update(privacyDeletionRequests)
      .set({ status: 'processing', phase: 'processing', updatedAt: now })
      .where(
        and(
          eq(privacyDeletionRequests.id, id),
          // Exclusive claim: only one worker may transition requested → processing.
          eq(privacyDeletionRequests.status, 'requested'),
        ),
      )
      .returning();
    return row ?? null;
  }

  async updateDeletionPhase(
    id: string,
    phase: string,
    phasesJson: Record<string, string>,
  ): Promise<void> {
    await this.db
      .update(privacyDeletionRequests)
      .set({ phase, phasesJson, updatedAt: utcNow() })
      .where(eq(privacyDeletionRequests.id, id));
  }

  async markDeletionCompleted(
    id: string,
    phasesJson: Record<string, string>,
  ): Promise<PrivacyDeletionRequestRow | null> {
    const now = utcNow();
    const [row] = await this.db
      .update(privacyDeletionRequests)
      .set({
        status: 'completed',
        phase: 'completed',
        phasesJson,
        completedAt: now,
        updatedAt: now,
        errorCode: null,
        errorMessage: null,
      })
      // Terminal transitions must not overwrite another terminal outcome.
      .where(
        and(
          eq(privacyDeletionRequests.id, id),
          eq(privacyDeletionRequests.status, 'processing'),
        ),
      )
      .returning();
    return row ?? null;
  }

  async markDeletionFailed(
    id: string,
    errorCode: string,
    errorMessage: string,
    phasesJson: Record<string, string>,
  ): Promise<PrivacyDeletionRequestRow | null> {
    const now = utcNow();
    const [row] = await this.db
      .update(privacyDeletionRequests)
      .set({
        status: 'failed',
        phase: 'failed',
        phasesJson,
        errorCode,
        errorMessage: errorMessage.slice(0, 500),
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(privacyDeletionRequests.id, id))
      .returning();
    return row ?? null;
  }

  /** Count incomplete deletions (ops / tests). */
  async countIncompleteDeletions(): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(privacyDeletionRequests)
      .where(inArray(privacyDeletionRequests.status, ['requested', 'processing']));
    return Number(row?.count ?? 0);
  }
}

export const PRIVACY_EXPORT_SCHEMA_VERSION = EXPORT_SCHEMA_VERSION;
export const PRIVACY_EXPORT_MAX_ARTIFACT_BYTES = MAX_ARTIFACT_BYTES;
