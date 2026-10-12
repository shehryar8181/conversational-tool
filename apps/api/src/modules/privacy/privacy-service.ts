import { revokeAllAuthSessionsForUser } from '@project/auth';
import {
  DATA_CATEGORY_REGISTRY,
  normalizeEmail,
  PrivacyRequestsRepository,
  UsersRepository,
  type AppDatabase,
  type PrivacyDeletionRequestRow,
  type PrivacyExportRequestRow,
} from '@project/db';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import type { ApiQueueService } from '../../services/queue-service.js';
import type {
  PrivacyDeletionStatusResponse,
  PrivacyExportStatusResponse,
  PrivacyOverviewResponse,
  RequestPrivacyDeletionInput,
} from './privacy-schemas.js';

function toExportStatus(row: PrivacyExportRequestRow): PrivacyExportStatusResponse {
  const downloadAvailable =
    row.status === 'ready' &&
    Boolean(row.artifactJson) &&
    (row.expiresAt === null || row.expiresAt.getTime() > Date.now());
  return {
    id: row.id,
    status: row.status,
    schemaVersion: row.schemaVersion,
    cutoffAt: row.cutoffAt.toISOString(),
    categories: row.categoriesJson,
    artifactBytes: row.artifactBytes,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    errorCode: row.errorCode,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    downloadAvailable,
  };
}

function toDeletionStatus(row: PrivacyDeletionRequestRow): PrivacyDeletionStatusResponse {
  return {
    id: row.id,
    status: row.status,
    phase: row.phase,
    phases: row.phasesJson,
    errorCode: row.errorCode,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

export class PrivacyService {
  constructor(
    private readonly db: AppDatabase,
    private readonly queueService?: ApiQueueService,
  ) {}

  getOverview(): PrivacyOverviewResponse {
    return {
      categories: DATA_CATEGORY_REGISTRY.map((c) => ({
        id: c.id,
        description: c.description,
        export: c.export,
        deletion: c.deletion,
        notes: c.notes,
      })),
      limitations: [
        'Already delivered emails remain in recipient mailboxes.',
        'External AI providers may retain copies according to their own policies; this product does not claim verified provider-side erasure.',
        'Immutable backups remain until their scheduled expiry.',
        'Offline desktop installations clear local preferences only when the app next observes the deleted account state.',
      ],
    };
  }

  async getExportStatus(userId: string): Promise<PrivacyExportStatusResponse | null> {
    try {
      await this.assertActiveAccount(userId);
      const repo = new PrivacyRequestsRepository(this.db);
      const row = await repo.findActiveExportForUser(userId);
      return row ? toExportStatus(row) : null;
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async requestExport(userId: string): Promise<PrivacyExportStatusResponse> {
    try {
      await this.assertActiveAccount(userId);
      const repo = new PrivacyRequestsRepository(this.db);

      const activeDeletion = await repo.findActiveDeletionForUser(userId);
      if (activeDeletion) {
        throw new ApiError('CONFLICT', 'Account deletion is in progress.');
      }

      const existing = await repo.findActiveExportForUser(userId);
      if (existing) {
        return toExportStatus(existing);
      }

      const created = await repo.createExportRequest(userId);
      try {
        if (this.queueService?.isConnected()) {
          await this.queueService.enqueuePrivacyExport({
            exportRequestId: created.id,
            userId,
          });
        }
      } catch {
        // Leave request in 'requested' for worker/ops recovery; do not claim ready.
      }
      return toExportStatus(created);
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async downloadExport(
    userId: string,
    exportId: string,
  ): Promise<{ readonly filename: string; readonly body: string; readonly contentType: string }> {
    try {
      await this.assertActiveAccount(userId);
      const repo = new PrivacyRequestsRepository(this.db);
      const row = await repo.getExportForUser(userId, exportId);
      if (!row) {
        throw new ApiError('NOT_FOUND', 'Export not found.');
      }
      if (row.status !== 'ready' || !row.artifactJson) {
        throw new ApiError('CONFLICT', 'Export is not ready for download.');
      }
      if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
        await repo.expireReadyExports();
        throw new ApiError('CONFLICT', 'Export has expired.');
      }
      return {
        filename: `account-export-${row.id}.json`,
        body: row.artifactJson,
        contentType: 'application/json; charset=utf-8',
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async getDeletionStatus(userId: string): Promise<PrivacyDeletionStatusResponse | null> {
    try {
      const repo = new PrivacyRequestsRepository(this.db);
      // Allow status while soft-deleted / in progress.
      const active = await repo.findActiveDeletionForUser(userId);
      if (active) {
        return toDeletionStatus(active);
      }
      const latest = await repo.getLatestDeletionForUser(userId);
      return latest ? toDeletionStatus(latest) : null;
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async requestDeletion(
    userId: string,
    input: RequestPrivacyDeletionInput,
  ): Promise<PrivacyDeletionStatusResponse> {
    try {
      const users = new UsersRepository(this.db);
      const user = await users.findActiveById(userId);
      if (!user || user.status !== 'ACTIVE') {
        throw new ApiError('FORBIDDEN', 'Account is not available.');
      }

      if (normalizeEmail(input.emailConfirmation) !== normalizeEmail(user.email)) {
        throw new ApiError('VALIDATION_ERROR', 'Email confirmation does not match this account.');
      }

      const repo = new PrivacyRequestsRepository(this.db);
      const existing = await repo.findActiveDeletionForUser(userId);
      if (existing) {
        return toDeletionStatus(existing);
      }

      const created = await repo.createDeletionRequest(userId);

      // Freeze account immediately: soft-delete, disable, revoke sessions, invalidate exports.
      await users.softDeleteAndDisable(userId);
      await revokeAllAuthSessionsForUser(this.db, userId);
      await repo.invalidateExportsForUser(userId);
      await repo.updateDeletionPhase(created.id, 'frozen', {
        freeze: 'completed',
      });

      try {
        if (this.queueService?.isConnected()) {
          await this.queueService.enqueuePrivacyPurge({
            deletionRequestId: created.id,
            userId,
          });
        }
      } catch {
        // Request remains durable for worker recovery.
      }

      const refreshed = await repo.getDeletionById(created.id);
      return toDeletionStatus(refreshed ?? created);
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  private async assertActiveAccount(userId: string): Promise<void> {
    const users = new UsersRepository(this.db);
    const user = await users.findActiveById(userId);
    if (!user || user.status !== 'ACTIVE') {
      throw new ApiError('FORBIDDEN', 'Account is not available.');
    }
    const repo = new PrivacyRequestsRepository(this.db);
    const deletion = await repo.findActiveDeletionForUser(userId);
    if (deletion) {
      throw new ApiError('CONFLICT', 'Account deletion is in progress.');
    }
  }
}
