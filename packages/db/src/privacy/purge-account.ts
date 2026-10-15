import { and, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';

import type { AppDatabase } from '../client/index.js';
import { withTransaction } from '../client/transaction.js';
import { utcNow } from '../lib/timestamps.js';
import {
  adminUsers,
  aiQuotaReservations,
  aiUsageEvents,
  authAccounts,
  authSessions,
  authVerifications,
  conversationSessions,
  conversationTurns,
  devices,
  entitlementAssignments,
  modelRoutingOverrides,
  notificationDeliveries,
  paddleCheckoutAttempts,
  paddleSubscriptions,
  paddleWebhookEvents,
  privacyExportRequests,
  productAnalyticsEvents,
  promptActiveVersions,
  promptVersions,
  resumeImports,
  userProfessionalProfiles,
  users,
  workspaceMembers,
  workspaces,
} from '../schema/index.js';

export type PurgePhaseStatus =
  | 'completed'
  | 'skipped'
  | 'failed'
  | 'retained'
  | 'local_only'
  | 'external_boundary';

export type PurgePhaseResult = Record<string, PurgePhaseStatus>;

/**
 * Application-controlled account purge phases (M50).
 * Caller must have already disabled/soft-deleted the account and revoked sessions.
 * Admin audit logs are intentionally retained (documented exception).
 */
export async function purgeAccountData(
  db: AppDatabase,
  input: { readonly userId: string; readonly deletionRequestId: string; readonly email: string },
): Promise<PurgePhaseResult> {
  const phases: PurgePhaseResult = {};

  await withTransaction(db, async (tx) => {
    await tx.delete(conversationTurns).where(eq(conversationTurns.userId, input.userId));
    await tx.delete(conversationSessions).where(eq(conversationSessions.userId, input.userId));
    phases.conversation_history = 'completed';

    await tx
      .delete(userProfessionalProfiles)
      .where(eq(userProfessionalProfiles.userId, input.userId));
    phases.professional_profile = 'completed';

    await tx.delete(resumeImports).where(eq(resumeImports.userId, input.userId));
    phases.resume_imports = 'completed';

    await tx.delete(devices).where(eq(devices.userId, input.userId));
    phases.devices = 'completed';

    await tx.delete(aiQuotaReservations).where(eq(aiQuotaReservations.userId, input.userId));
    phases.quota_reservations = 'completed';

    await tx.delete(aiUsageEvents).where(eq(aiUsageEvents.userId, input.userId));
    phases.ai_usage_events = 'completed';

    await tx.delete(productAnalyticsEvents).where(eq(productAnalyticsEvents.userId, input.userId));
    phases.product_analytics_events = 'completed';

    await tx.delete(entitlementAssignments).where(eq(entitlementAssignments.userId, input.userId));
    phases.entitlement_assignments = 'completed';

    const attemptIds = await tx
      .select({ id: paddleCheckoutAttempts.id })
      .from(paddleCheckoutAttempts)
      .where(eq(paddleCheckoutAttempts.userId, input.userId));
    if (attemptIds.length > 0) {
      const ids = attemptIds.map((row) => row.id);
      await tx
        .delete(paddleWebhookEvents)
        .where(inArray(paddleWebhookEvents.checkoutAttemptId, ids));
    }
    await tx.delete(paddleCheckoutAttempts).where(eq(paddleCheckoutAttempts.userId, input.userId));
    phases.paddle_checkout_attempts = 'completed';
    phases.paddle_webhook_events = 'completed';

    await tx.delete(paddleSubscriptions).where(eq(paddleSubscriptions.userId, input.userId));
    phases.paddle_subscriptions = 'completed';

    await tx.delete(authSessions).where(eq(authSessions.userId, input.userId));
    await tx.delete(authAccounts).where(eq(authAccounts.userId, input.userId));
    phases.auth_credentials = 'completed';
    phases.auth_sessions = 'completed';

    // Verifications keyed by email identifier (Better Auth).
    await tx
      .delete(authVerifications)
      .where(sql`lower(${authVerifications.identifier}) = lower(${input.email})`);
    phases.auth_verifications = 'completed';

    await tx
      .update(notificationDeliveries)
      .set({
        recipientEmail: 'deleted@invalid.local',
        variablesJson: '{}',
        userId: null,
      })
      .where(eq(notificationDeliveries.userId, input.userId));
    phases.notification_deliveries = 'completed';

    await tx.delete(adminUsers).where(eq(adminUsers.userId, input.userId));
    phases.admin_grants = 'completed';

    await tx
      .update(promptVersions)
      .set({ createdByUserId: null, publishedByUserId: null })
      .where(
        or(
          eq(promptVersions.createdByUserId, input.userId),
          eq(promptVersions.publishedByUserId, input.userId),
        ),
      );
    await tx
      .update(promptActiveVersions)
      .set({ updatedByUserId: null })
      .where(eq(promptActiveVersions.updatedByUserId, input.userId));
    phases.prompt_actor_metadata = 'completed';

    await tx
      .update(modelRoutingOverrides)
      .set({ updatedByUserId: null })
      .where(eq(modelRoutingOverrides.updatedByUserId, input.userId));
    phases.model_routing_actor_metadata = 'completed';

    await tx.delete(workspaceMembers).where(eq(workspaceMembers.userId, input.userId));
    const now = utcNow();
    await tx
      .update(workspaces)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(
          eq(workspaces.personalOwnerUserId, input.userId),
          eq(workspaces.type, 'PERSONAL'),
          isNull(workspaces.deletedAt),
        ),
      );
    phases.workspaces = 'completed';

    // Clear any remaining export artifacts for this account.
    await tx
      .update(privacyExportRequests)
      .set({
        status: 'expired',
        artifactJson: null,
        artifactBytes: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(privacyExportRequests.userId, input.userId),
          sql`${privacyExportRequests.status} in ('requested', 'processing', 'ready')`,
        ),
      );
    phases.privacy_export_artifacts = 'completed';

    // Anonymize the soft-deleted user row (keep UUID for restrict FKs e.g. audit actor).
    await tx
      .update(users)
      .set({
        email: `deleted+${input.deletionRequestId}@invalid.local`,
        displayName: null,
        avatarUrl: null,
        emailVerified: false,
        status: 'DISABLED',
        productAnalyticsEnabled: false,
        deletedAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, input.userId));
    phases.account_profile = 'completed';

    phases.admin_audit_logs = 'retained';
    phases.electron_local_prefs = 'local_only';
    phases.external_providers = 'external_boundary';
  });

  return phases;
}

const PRODUCT_ANALYTICS_TTL_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Bounded retention cleanup for expired verifications, stale resume text,
 * and aged product analytics events.
 */
export async function runPrivacyRetentionCleanup(
  db: AppDatabase,
  now = utcNow(),
): Promise<{
  verificationsDeleted: number;
  resumeImportsCleared: number;
  productAnalyticsDeleted: number;
}> {
  const expiredVerifications = await db
    .delete(authVerifications)
    .where(lt(authVerifications.expiresAt, now))
    .returning({ id: authVerifications.id });

  const expiredResumes = await db
    .update(resumeImports)
    .set({
      extractedText: null,
      structuredDraft: null,
      status: 'discarded',
      discardedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        lt(resumeImports.expiresAt, now),
        sql`${resumeImports.status} in ('extracted', 'analyzed', 'failed')`,
      ),
    )
    .returning({ id: resumeImports.id });

  const analyticsCutoff = new Date(now.getTime() - PRODUCT_ANALYTICS_TTL_MS);
  const expiredAnalytics = await db
    .delete(productAnalyticsEvents)
    .where(lt(productAnalyticsEvents.occurredAt, analyticsCutoff))
    .returning({ id: productAnalyticsEvents.id });

  return {
    verificationsDeleted: expiredVerifications.length,
    resumeImportsCleared: expiredResumes.length,
    productAnalyticsDeleted: expiredAnalytics.length,
  };
}
