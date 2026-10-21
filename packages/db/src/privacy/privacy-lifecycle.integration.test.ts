import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import '../load-root-env.js';

import type { DatabaseHandle } from '../client/connection.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import { createUserWithPersonalWorkspace } from '../repositories/onboarding.js';
import { PrivacyRequestsRepository } from '../repositories/privacy-requests-repository.js';
import { ProfessionalProfileRepository } from '../repositories/professional-profile-repository.js';
import { UsersRepository } from '../repositories/users-repository.js';
import {
  adminAuditLogs,
  aiUsageEvents,
  authAccounts,
  conversationSessions,
  conversationTurns,
  devices,
  privacyExportRequests,
  userProfessionalProfiles,
  users,
} from '../schema/index.js';
import { ensureMigratedTestDatabase, truncateAllTables } from '../testing/test-database.js';
import { buildPrivacyExportSnapshot } from './build-export.js';
import {
  processPrivacyDeletionRequest,
  processPrivacyExportRequest,
  processPrivacyRetentionPass,
} from './process-privacy-jobs.js';

describe('privacy lifecycle (M50)', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    const setup = await ensureMigratedTestDatabase();
    handle = setup.handle;
  }, 120_000);

  afterAll(async () => {
    await handle?.close();
  });

  beforeEach(async () => {
    await truncateAllTables(handle);
  }, 60_000);

  it('builds an allowlisted export without secrets and marks completeness', async () => {
    const onboarded = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `export-owner-${createId()}@example.com`, displayName: 'Export Owner' },
    });
    const userId = onboarded.user.id;

    await new ProfessionalProfileRepository(handle.db).upsertForOwner(userId, {
      personalizationEnabled: false,
      professionalSummary: 'Senior engineer',
      currentRole: 'Engineer',
    });

    await handle.db.insert(authAccounts).values({
      id: createId(),
      userId,
      accountId: userId,
      providerId: 'credential',
      password: 'hash-must-not-leak',
      createdAt: utcNow(),
      updatedAt: utcNow(),
    });

    const privacy = new PrivacyRequestsRepository(handle.db);
    const request = await privacy.createExportRequest(userId);
    const result = await processPrivacyExportRequest(handle.db, {
      exportRequestId: request.id,
      userId,
    });
    expect(result.status).toBe('ready');

    const ready = await privacy.getExportForUser(userId, request.id);
    expect(ready?.status).toBe('ready');
    expect(ready?.artifactJson).toBeTruthy();
    expect(ready?.artifactJson).not.toContain('hash-must-not-leak');

    const parsed = JSON.parse(ready!.artifactJson!) as {
      completeness: string;
      account: { email: string };
      professionalProfile: { professionalSummary: string | null };
      categories: Record<string, string>;
    };
    expect(parsed.completeness).toBe('complete');
    expect(parsed.account.email).toContain('export-owner-');
    expect(parsed.professionalProfile.professionalSummary).toBe('Senior engineer');
    expect(parsed.categories.auth_credentials).toBe('excluded');
  });

  it('rejects cross-account export ownership lookups', async () => {
    const a = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `a-${createId()}@example.com` },
    });
    const b = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `b-${createId()}@example.com` },
    });
    const privacy = new PrivacyRequestsRepository(handle.db);
    const request = await privacy.createExportRequest(a.user.id);
    await processPrivacyExportRequest(handle.db, {
      exportRequestId: request.id,
      userId: a.user.id,
    });

    const stolen = await privacy.getExportForUser(b.user.id, request.id);
    expect(stolen).toBeNull();
  });

  it('deletes account-linked data, anonymizes the user, and retains audit logs', async () => {
    const onboarded = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `delete-me-${createId()}@example.com`, displayName: 'Delete Me' },
    });
    const userId = onboarded.user.id;

    await new ProfessionalProfileRepository(handle.db).upsertForOwner(userId, {
      personalizationEnabled: true,
      professionalSummary: 'Should be removed',
    });

    const sessionId = createId();
    const now = utcNow();
    await handle.db.insert(conversationSessions).values({
      id: sessionId,
      userId,
      title: 'Private chat',
      conversationMode: 'interview',
      startedAt: now,
      lastActivityAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await handle.db.insert(conversationTurns).values({
      id: createId(),
      sessionId,
      userId,
      requestId: createId(),
      turnIndex: 0,
      questionText: 'secret question',
      answerText: 'secret answer',
      completedAt: now,
      createdAt: now,
    });

    await handle.db.insert(devices).values({
      id: createId(),
      userId,
      clientInstanceId: createId(),
      name: 'Laptop',
      platform: 'WINDOWS',
      createdAt: now,
      updatedAt: now,
    });

    await handle.db.insert(aiUsageEvents).values({
      id: createId(),
      attemptId: createId(),
      correlationId: 'corr-1',
      userId,
      feature: 'assistance',
      operation: 'answer',
      provider: 'openai',
      model: 'gpt-test',
      outcome: 'success',
      measurementSource: 'provider',
      inputTokens: 1,
      outputTokens: 1,
      totalTokens: 2,
      startedAt: now,
      completedAt: now,
      createdAt: now,
    });

    await handle.db.insert(adminAuditLogs).values({
      id: createId(),
      action: 'admin.user.status.changed',
      targetType: 'user',
      actorUserId: userId,
      targetId: userId,
      metadata: { note: 'retain-me' },
      createdAt: now,
    });

    const usersRepo = new UsersRepository(handle.db);
    await usersRepo.softDeleteAndDisable(userId);

    const privacy = new PrivacyRequestsRepository(handle.db);
    const deletion = await privacy.createDeletionRequest(userId);
    const result = await processPrivacyDeletionRequest(handle.db, {
      deletionRequestId: deletion.id,
      userId,
    });
    expect(result.status).toBe('completed');

    const profileRows = await handle.db
      .select()
      .from(userProfessionalProfiles)
      .where(eq(userProfessionalProfiles.userId, userId));
    expect(profileRows).toHaveLength(0);

    const turns = await handle.db
      .select()
      .from(conversationTurns)
      .where(eq(conversationTurns.userId, userId));
    expect(turns).toHaveLength(0);

    const deviceRows = await handle.db.select().from(devices).where(eq(devices.userId, userId));
    expect(deviceRows).toHaveLength(0);

    const usage = await handle.db
      .select()
      .from(aiUsageEvents)
      .where(eq(aiUsageEvents.userId, userId));
    expect(usage).toHaveLength(0);

    const [user] = await handle.db.select().from(users).where(eq(users.id, userId));
    expect(user?.email).toMatch(/^deleted\+/);
    expect(user?.displayName).toBeNull();
    expect(user?.status).toBe('DISABLED');
    expect(user?.deletedAt).not.toBeNull();

    const audits = await handle.db
      .select()
      .from(adminAuditLogs)
      .where(eq(adminAuditLogs.actorUserId, userId));
    expect(audits).toHaveLength(1);

    const completed = await privacy.getDeletionById(deletion.id);
    expect(completed?.status).toBe('completed');
    expect(completed?.phasesJson.admin_audit_logs).toBe('retained');
  });

  it('expires ready exports during retention cleanup', async () => {
    const onboarded = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `retain-${createId()}@example.com` },
    });
    const privacy = new PrivacyRequestsRepository(handle.db);
    const request = await privacy.createExportRequest(onboarded.user.id);
    await privacy.markExportProcessing(request.id);
    await privacy.markExportReady(request.id, {
      artifactJson: JSON.stringify({ schemaVersion: '1', ok: true }),
      categoriesJson: { account_profile: 'included' },
    });

    await handle.db
      .update(privacyExportRequests)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(privacyExportRequests.id, request.id));

    const result = await processPrivacyRetentionPass(handle.db);
    expect(result.exportsExpired).toBeGreaterThanOrEqual(1);

    const expired = await privacy.getExportById(request.id);
    expect(expired?.status).toBe('expired');
    expect(expired?.artifactJson).toBeNull();
  });

  it('does not resurrect a failed export via markExportReady', async () => {
    const onboarded = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `export-guard-${createId()}@example.com` },
    });
    const privacy = new PrivacyRequestsRepository(handle.db);
    const request = await privacy.createExportRequest(onboarded.user.id);
    await privacy.markExportProcessing(request.id);
    await privacy.markExportFailed(request.id, 'GENERATION_FAILED', 'synthetic failure');

    const resurrected = await privacy.markExportReady(request.id, {
      artifactJson: JSON.stringify({ schemaVersion: '1', leaked: true }),
      categoriesJson: { account_profile: 'included' },
    });
    expect(resurrected).toBeNull();

    const latest = await privacy.getExportById(request.id);
    expect(latest?.status).toBe('failed');
    expect(latest?.artifactJson).toBeNull();
  });

  it('continues deletion from processing on sequential redelivery without resurrecting unrelated users', async () => {
    const onboarded = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `delete-redeliver-${createId()}@example.com` },
    });
    const bystander = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `bystander-${createId()}@example.com` },
    });
    const usersRepo = new UsersRepository(handle.db);
    await usersRepo.softDeleteAndDisable(onboarded.user.id);

    const privacy = new PrivacyRequestsRepository(handle.db);
    const deletion = await privacy.createDeletionRequest(onboarded.user.id);
    const claimed = await privacy.markDeletionProcessing(deletion.id);
    expect(claimed?.status).toBe('processing');

    const first = await processPrivacyDeletionRequest(handle.db, {
      deletionRequestId: deletion.id,
      userId: onboarded.user.id,
    });
    expect(first.status).toBe('completed');

    const second = await processPrivacyDeletionRequest(handle.db, {
      deletionRequestId: deletion.id,
      userId: onboarded.user.id,
    });
    expect(second.status).toBe('completed');

    const [bystanderUser] = await handle.db
      .select()
      .from(users)
      .where(eq(users.id, bystander.user.id));
    expect(bystanderUser?.email).not.toMatch(/^deleted\+/);
    expect(bystanderUser?.deletedAt).toBeNull();
  });

  it('serializes concurrent deletion claims so only one purge completes', async () => {
    const onboarded = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `delete-race-${createId()}@example.com` },
    });
    const usersRepo = new UsersRepository(handle.db);
    await usersRepo.softDeleteAndDisable(onboarded.user.id);

    const privacy = new PrivacyRequestsRepository(handle.db);
    const deletion = await privacy.createDeletionRequest(onboarded.user.id);

    const outcomes = await Promise.all([
      processPrivacyDeletionRequest(handle.db, {
        deletionRequestId: deletion.id,
        userId: onboarded.user.id,
      }),
      processPrivacyDeletionRequest(handle.db, {
        deletionRequestId: deletion.id,
        userId: onboarded.user.id,
      }),
    ]);

    const completed = outcomes.filter((item) => item.status === 'completed').length;
    const skipped = outcomes.filter((item) => item.status === 'skipped').length;
    expect(completed + skipped).toBe(2);
    expect(completed).toBeGreaterThanOrEqual(1);

    const after = await privacy.getDeletionById(deletion.id);
    expect(after?.status).toBe('completed');

    const [user] = await handle.db.select().from(users).where(eq(users.id, onboarded.user.id));
    expect(user?.email).toMatch(/^deleted\+/);
  });

  it('does not treat personalization off as account deletion', async () => {
    const onboarded = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `consent-${createId()}@example.com` },
    });
    const profiles = new ProfessionalProfileRepository(handle.db);
    await profiles.upsertForOwner(onboarded.user.id, {
      personalizationEnabled: true,
      professionalSummary: 'Keep me',
    });
    await profiles.setPersonalizationEnabled(onboarded.user.id, false);

    const snapshot = await buildPrivacyExportSnapshot(handle.db, onboarded.user.id, utcNow());
    const parsed = JSON.parse(snapshot.artifactJson) as {
      professionalProfile: { personalizationEnabled: boolean; professionalSummary: string };
    };
    expect(parsed.professionalProfile.personalizationEnabled).toBe(false);
    expect(parsed.professionalProfile.professionalSummary).toBe('Keep me');
  });
});
