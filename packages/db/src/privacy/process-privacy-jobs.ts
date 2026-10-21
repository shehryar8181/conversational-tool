import type { AppDatabase } from '../client/index.js';
import { PrivacyRequestsRepository } from '../repositories/privacy-requests-repository.js';
import { UsersRepository } from '../repositories/users-repository.js';
import { buildPrivacyExportSnapshot } from './build-export.js';
import { purgeAccountData, runPrivacyRetentionCleanup } from './purge-account.js';

/**
 * Worker-side export generation (idempotent).
 */
export async function processPrivacyExportRequest(
  db: AppDatabase,
  input: { readonly exportRequestId: string; readonly userId: string },
): Promise<{ readonly status: 'ready' | 'failed' | 'skipped' }> {
  const repo = new PrivacyRequestsRepository(db);
  const row = await repo.getExportById(input.exportRequestId);
  if (!row) {
    return { status: 'skipped' };
  }
  if (row.userId !== input.userId) {
    await repo.markExportFailed(row.id, 'OWNERSHIP_MISMATCH', 'Export ownership mismatch.');
    return { status: 'failed' };
  }
  if (row.status === 'ready') {
    return { status: 'ready' };
  }
  if (row.status === 'failed' || row.status === 'expired') {
    return { status: 'skipped' };
  }

  const activeDeletion = await repo.findActiveDeletionForUser(input.userId);
  if (activeDeletion) {
    await repo.markExportFailed(row.id, 'ACCOUNT_DELETING', 'Account deletion is in progress.');
    return { status: 'failed' };
  }

  const users = new UsersRepository(db);
  const user = await users.findActiveById(input.userId);
  if (!user || user.status !== 'ACTIVE') {
    await repo.markExportFailed(row.id, 'ACCOUNT_UNAVAILABLE', 'Account is not available for export.');
    return { status: 'failed' };
  }

  if (row.status === 'requested') {
    const claimed = await repo.markExportProcessing(row.id);
    if (!claimed) {
      // Another worker claimed it; re-read outcome.
      const latest = await repo.getExportById(row.id);
      if (latest?.status === 'ready') {
        return { status: 'ready' };
      }
      if (latest?.status === 'failed' || latest?.status === 'expired') {
        return { status: 'skipped' };
      }
    }
  }

  try {
    const built = await buildPrivacyExportSnapshot(db, input.userId, row.cutoffAt);
    const ready = await repo.markExportReady(row.id, {
      artifactJson: built.artifactJson,
      categoriesJson: built.categoriesJson,
    });
    if (!ready || ready.status === 'failed') {
      return { status: 'failed' };
    }
    return { status: 'ready' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Export generation failed.';
    await repo.markExportFailed(row.id, 'GENERATION_FAILED', message);
    return { status: 'failed' };
  }
}

/**
 * Worker-side account purge (idempotent).
 */
export async function processPrivacyDeletionRequest(
  db: AppDatabase,
  input: { readonly deletionRequestId: string; readonly userId: string },
): Promise<{ readonly status: 'completed' | 'failed' | 'skipped' }> {
  const repo = new PrivacyRequestsRepository(db);
  const row = await repo.getDeletionById(input.deletionRequestId);
  if (!row) {
    return { status: 'skipped' };
  }
  if (row.userId !== input.userId) {
    await repo.markDeletionFailed(
      row.id,
      'OWNERSHIP_MISMATCH',
      'Deletion ownership mismatch.',
      row.phasesJson,
    );
    return { status: 'failed' };
  }
  if (row.status === 'completed') {
    return { status: 'completed' };
  }
  if (row.status === 'failed') {
    return { status: 'skipped' };
  }

  // Claim requested → processing. If already processing (crash recovery / redelivery), continue.
  // Concurrent claimants that lose the CAS re-read and avoid overlapping purge.
  if (row.status === 'requested') {
    const claimed = await repo.markDeletionProcessing(row.id);
    if (!claimed) {
      const latest = await repo.getDeletionById(row.id);
      if (latest?.status === 'completed') {
        return { status: 'completed' };
      }
      if (latest?.status === 'failed') {
        return { status: 'skipped' };
      }
      return { status: 'skipped' };
    }
  }
  await repo.invalidateExportsForUser(input.userId);

  const users = new UsersRepository(db);
  const user = await users.findById(input.userId);
  if (!user) {
    await repo.markDeletionFailed(row.id, 'USER_NOT_FOUND', 'User not found.', row.phasesJson);
    return { status: 'failed' };
  }

  // Capture email before anonymization for verification cleanup.
  const email = user.email;

  try {
    await repo.updateDeletionPhase(row.id, 'purging', {
      ...row.phasesJson,
      freeze: 'completed',
    });

    const phases = await purgeAccountData(db, {
      userId: input.userId,
      deletionRequestId: row.id,
      email,
    });

    await repo.markDeletionCompleted(row.id, {
      ...phases,
      freeze: 'completed',
    });
    return { status: 'completed' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Purge failed.';
    await repo.markDeletionFailed(row.id, 'PURGE_FAILED', message, {
      ...row.phasesJson,
      freeze: 'completed',
      purge: 'failed',
    });
    return { status: 'failed' };
  }
}

export async function processPrivacyRetentionPass(db: AppDatabase): Promise<{
  readonly verificationsDeleted: number;
  readonly exportsExpired: number;
  readonly resumeImportsCleared: number;
  readonly productAnalyticsDeleted: number;
}> {
  const repo = new PrivacyRequestsRepository(db);
  const exportsExpired = await repo.expireReadyExports();
  const rest = await runPrivacyRetentionCleanup(db);
  return {
    verificationsDeleted: rest.verificationsDeleted,
    exportsExpired,
    resumeImportsCleared: rest.resumeImportsCleared,
    productAnalyticsDeleted: rest.productAnalyticsDeleted,
  };
}
