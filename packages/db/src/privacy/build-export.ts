import { and, desc, eq, inArray, isNull } from 'drizzle-orm';

import type { AppDatabase } from '../client/index.js';
import { PRIVACY_EXPORT_SCHEMA_VERSION } from '../repositories/privacy-requests-repository.js';
import {
  aiQuotaReservations,
  aiUsageEvents,
  conversationSessions,
  conversationTurns,
  devices,
  entitlementAssignments,
  paddleCheckoutAttempts,
  paddleSubscriptions,
  users,
  userProfessionalProfiles,
  workspaceMembers,
  workspaces,
} from '../schema/index.js';
import { DATA_CATEGORY_REGISTRY } from './data-inventory.js';

export interface BuiltPrivacyExport {
  readonly artifactJson: string;
  readonly categoriesJson: Record<string, string>;
}

/**
 * Build an allowlisted, account-scoped export snapshot (M50).
 * Never includes passwords, tokens, provider keys, or other users' data.
 */
export async function buildPrivacyExportSnapshot(
  db: AppDatabase,
  userId: string,
  cutoffAt: Date,
): Promise<BuiltPrivacyExport> {
  const categories: Record<string, string> = {};

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      emailVerified: users.emailVerified,
      status: users.status,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  if (!user) {
    throw new Error('User not found for export.');
  }
  categories.account_profile = 'included';

  const [profile] = await db
    .select()
    .from(userProfessionalProfiles)
    .where(eq(userProfessionalProfiles.userId, userId))
    .limit(1);
  categories.professional_profile = profile ? 'included' : 'absent';

  const deviceRows = await db
    .select({
      id: devices.id,
      name: devices.name,
      platform: devices.platform,
      appVersion: devices.appVersion,
      lastSeenAt: devices.lastSeenAt,
      createdAt: devices.createdAt,
      revokedAt: devices.revokedAt,
    })
    .from(devices)
    .where(eq(devices.userId, userId));
  categories.devices = 'included';

  const memberships = await db
    .select({
      workspaceId: workspaceMembers.workspaceId,
      role: workspaceMembers.role,
      workspaceName: workspaces.name,
      workspaceType: workspaces.type,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(and(eq(workspaceMembers.userId, userId), isNull(workspaces.deletedAt)));
  categories.workspaces = 'included';

  const sessions = await db
    .select({
      id: conversationSessions.id,
      title: conversationSessions.title,
      conversationMode: conversationSessions.conversationMode,
      createdAt: conversationSessions.createdAt,
      updatedAt: conversationSessions.updatedAt,
      endedAt: conversationSessions.endedAt,
    })
    .from(conversationSessions)
    .where(and(eq(conversationSessions.userId, userId), isNull(conversationSessions.deletedAt)))
    .orderBy(desc(conversationSessions.lastActivityAt))
    .limit(200);

  const allTurns: Array<{
    id: string;
    sessionId: string;
    turnIndex: number;
    questionText: string;
    answerText: string | null;
    completedAt: Date;
  }> = [];
  // Batch turn loads for all export sessions (avoids N+1 per-session queries).
  if (sessions.length > 0) {
    const sessionIds = sessions.map((session) => session.id);
    const batch = await db
      .select({
        id: conversationTurns.id,
        sessionId: conversationTurns.sessionId,
        turnIndex: conversationTurns.turnIndex,
        questionText: conversationTurns.questionText,
        answerText: conversationTurns.answerText,
        completedAt: conversationTurns.completedAt,
      })
      .from(conversationTurns)
      .where(
        and(eq(conversationTurns.userId, userId), inArray(conversationTurns.sessionId, sessionIds)),
      )
      .orderBy(conversationTurns.sessionId, conversationTurns.turnIndex)
      .limit(5_000);
    allTurns.push(...batch);
    if (batch.length >= 5_000) {
      categories.conversation_history = 'truncated';
    }
  }
  if (!categories.conversation_history) {
    categories.conversation_history = 'included';
  }

  const usage = await db
    .select({
      id: aiUsageEvents.id,
      feature: aiUsageEvents.feature,
      operation: aiUsageEvents.operation,
      provider: aiUsageEvents.provider,
      model: aiUsageEvents.model,
      outcome: aiUsageEvents.outcome,
      inputTokens: aiUsageEvents.inputTokens,
      outputTokens: aiUsageEvents.outputTokens,
      totalTokens: aiUsageEvents.totalTokens,
      startedAt: aiUsageEvents.startedAt,
      completedAt: aiUsageEvents.completedAt,
    })
    .from(aiUsageEvents)
    .where(eq(aiUsageEvents.userId, userId))
    .orderBy(desc(aiUsageEvents.completedAt))
    .limit(1_000);
  categories.ai_usage_events = 'included';

  const entitlements = await db
    .select({
      id: entitlementAssignments.id,
      policyKey: entitlementAssignments.policyKey,
      createdAt: entitlementAssignments.createdAt,
    })
    .from(entitlementAssignments)
    .where(eq(entitlementAssignments.userId, userId));
  categories.entitlement_assignments = 'included';

  const reservations = await db
    .select({
      id: aiQuotaReservations.id,
      status: aiQuotaReservations.status,
      createdAt: aiQuotaReservations.createdAt,
      windowEnd: aiQuotaReservations.windowEnd,
    })
    .from(aiQuotaReservations)
    .where(eq(aiQuotaReservations.userId, userId))
    .limit(200);
  categories.quota_reservations = 'metadata_only';

  const checkoutAttempts = await db
    .select({
      id: paddleCheckoutAttempts.id,
      planId: paddleCheckoutAttempts.planId,
      status: paddleCheckoutAttempts.status,
      createdAt: paddleCheckoutAttempts.createdAt,
      updatedAt: paddleCheckoutAttempts.updatedAt,
    })
    .from(paddleCheckoutAttempts)
    .where(eq(paddleCheckoutAttempts.userId, userId))
    .limit(200);
  categories.paddle_checkout_attempts = 'metadata_only';

  const subscriptions = await db
    .select({
      id: paddleSubscriptions.id,
      planId: paddleSubscriptions.planId,
      status: paddleSubscriptions.status,
      createdAt: paddleSubscriptions.createdAt,
      updatedAt: paddleSubscriptions.updatedAt,
    })
    .from(paddleSubscriptions)
    .where(eq(paddleSubscriptions.userId, userId))
    .limit(50);
  categories.paddle_subscriptions = 'metadata_only';

  for (const category of DATA_CATEGORY_REGISTRY) {
    if (category.export === 'exclude' && categories[category.id] === undefined) {
      categories[category.id] = 'excluded';
    }
  }
  categories.resume_imports = 'metadata_only_omitted_sensitive_text';
  categories.auth_sessions = 'metadata_only_omitted';
  categories.notification_deliveries = 'metadata_only_omitted';
  categories.auth_credentials = 'excluded';
  categories.auth_verifications = 'excluded';
  categories.admin_grants = 'excluded';
  categories.admin_audit_logs = 'excluded';
  categories.prompt_actor_metadata = 'excluded';
  categories.model_routing_actor_metadata = 'excluded';
  categories.privacy_export_artifacts = 'excluded';
  categories.electron_local_prefs = 'excluded_local_device';
  categories.paddle_webhook_events = 'excluded';

  const payload = {
    schemaVersion: PRIVACY_EXPORT_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    cutoffAt: cutoffAt.toISOString(),
    completeness:
      categories.conversation_history === 'truncated' ? ('incomplete' as const) : ('complete' as const),
    omittedReasons: {
      auth_credentials: 'Secrets and password hashes are never exported.',
      auth_verifications: 'One-time security tokens are never exported.',
      admin_audit_logs: 'Administrative audit records are not customer-exportable.',
      electron_local_prefs: 'Local desktop preferences are not stored on the server.',
      resume_imports:
        'Resume extracted text is sensitive operational state; approved facts appear under professionalProfile.',
      external_providers:
        'This export does not include copies held by external AI or email providers.',
      backups: 'Immutable backups are outside immediate application erasure.',
    },
    account: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      emailVerified: user.emailVerified,
      status: user.status,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    },
    professionalProfile: profile
      ? {
          personalizationEnabled: profile.personalizationEnabled,
          professionalSummary: profile.professionalSummary,
          currentRole: profile.currentRole,
          industry: profile.industry,
          skills: profile.skills,
          experiences: profile.experiences,
          projects: profile.projects,
          languages: profile.languages,
          links: profile.links,
          education: profile.education,
          goals: profile.goals,
          updatedAt: profile.updatedAt.toISOString(),
        }
      : null,
    devices: deviceRows.map((d) => ({
      id: d.id,
      name: d.name,
      platform: d.platform,
      appVersion: d.appVersion,
      lastSeenAt: d.lastSeenAt?.toISOString() ?? null,
      createdAt: d.createdAt.toISOString(),
      revokedAt: d.revokedAt?.toISOString() ?? null,
    })),
    workspaces: memberships.map((m) => ({
      workspaceId: m.workspaceId,
      role: m.role,
      name: m.workspaceName,
      type: m.workspaceType,
    })),
    conversationHistory: {
      sessions: sessions.map((s) => ({
        id: s.id,
        title: s.title,
        conversationMode: s.conversationMode,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
        endedAt: s.endedAt?.toISOString() ?? null,
      })),
      turns: allTurns.slice(0, 5_000).map((t) => ({
        id: t.id,
        sessionId: t.sessionId,
        turnIndex: t.turnIndex,
        questionText: t.questionText,
        answerText: t.answerText,
        completedAt: t.completedAt.toISOString(),
      })),
    },
    aiUsageEvents: usage.map((u) => ({
      id: u.id,
      feature: u.feature,
      operation: u.operation,
      provider: u.provider,
      model: u.model,
      outcome: u.outcome,
      inputTokens: u.inputTokens,
      outputTokens: u.outputTokens,
      totalTokens: u.totalTokens,
      startedAt: u.startedAt.toISOString(),
      completedAt: u.completedAt.toISOString(),
    })),
    entitlements: entitlements.map((e) => ({
      id: e.id,
      policyKey: e.policyKey,
      createdAt: e.createdAt.toISOString(),
    })),
    quotaReservations: reservations.map((r) => ({
      id: r.id,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      windowEnd: r.windowEnd.toISOString(),
    })),
    paddleCheckoutAttempts: checkoutAttempts.map((a) => ({
      id: a.id,
      planId: a.planId,
      status: a.status,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    })),
    paddleSubscriptions: subscriptions.map((s) => ({
      id: s.id,
      planId: s.planId,
      status: s.status,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
    categories,
  };

  return {
    artifactJson: JSON.stringify(payload),
    categoriesJson: categories,
  };
}
