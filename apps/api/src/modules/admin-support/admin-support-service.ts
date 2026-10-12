import type { Logger } from '@project/telemetry';
import type { AppDatabase } from '@project/db';

import type { ApiQueueService } from '../../services/queue-service.js';
import { AdminAuditService } from '../admin/admin-audit-service.js';
import { AdminUserManagementService } from '../admin-users/admin-user-management-service.js';

export interface AdminSupportServiceDeps {
  readonly db: AppDatabase;
  readonly logger: Logger;
  readonly queueService?: ApiQueueService;
}

/**
 * Minimal support diagnostics composing M42 account services + audit history.
 * Does not expose tokens, prompts, transcripts, or credentials.
 * Read-only: mutations remain on M42 routes with their own permissions.
 */
export class AdminSupportService {
  private readonly users: AdminUserManagementService;
  private readonly audit: AdminAuditService;
  private readonly logger: Logger;

  constructor(deps: AdminSupportServiceDeps) {
    this.users = new AdminUserManagementService(deps);
    this.audit = new AdminAuditService(deps.db);
    this.logger = deps.logger;
  }

  async getAccountDiagnostics(input: {
    readonly targetUserId: string;
    readonly actorUserId: string;
    readonly requestId?: string;
    readonly includeDevices: boolean;
  }) {
    const user = await this.users.getUser(input.targetUserId);
    const sessions = await this.users.listSessions(input.targetUserId);
    let devices: Awaited<ReturnType<AdminUserManagementService['listDevices']>> | null = null;
    if (input.includeDevices) {
      devices = await this.users.listDevices(input.targetUserId);
    }

    const usageTo = new Date();
    const usageFrom = new Date(usageTo.getTime() - 7 * 24 * 60 * 60 * 1000);
    let usage: {
      readonly from: string;
      readonly to: string;
      readonly summary: Awaited<ReturnType<AdminUserManagementService['getUsageSummary']>>;
    } | null = null;
    try {
      const summary = await this.users.getUsageSummary(input.targetUserId, {
        from: usageFrom,
        to: usageTo,
      });
      usage = {
        from: usageFrom.toISOString(),
        to: usageTo.toISOString(),
        summary,
      };
    } catch {
      usage = null;
    }

    const recentEvents = await this.audit.search({
      targetType: 'user',
      targetId: input.targetUserId,
      limit: 20,
      offset: 0,
    });

    // Best-effort access audit — do not fail the diagnostic read if logging fails.
    try {
      await this.audit.record({
        action: 'admin.support.diagnostics.viewed',
        targetType: 'user',
        actorUserId: input.actorUserId,
        targetId: input.targetUserId,
        requestId: input.requestId ?? null,
        metadata: {
          outcome: 'succeeded',
          includedDevices: input.includeDevices,
          includedUsage: usage !== null,
        },
      });
    } catch (error) {
      this.logger.warn('admin-support-diagnostics-audit-failed', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }

    const explanations: string[] = [];
    if (user.status === 'DISABLED') {
      explanations.push('Account is disabled; authenticated requests are denied.');
    }
    if (!user.emailVerified) {
      explanations.push('Email is not verified.');
    }
    if (sessions.sessions.length === 0) {
      explanations.push('No active auth sessions are currently recorded for this account.');
    }

    return {
      account: user,
      sessions: sessions.sessions.map((session) => ({
        id: session.id,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        expiresAt: session.expiresAt,
        // IP / UA already exposed by M42 session list when permitted; keep as-is.
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
      })),
      devices: devices?.devices ?? null,
      usage,
      recentSecurityEvents: recentEvents.events,
      explanations,
      limitations: [
        'Customer sign-in failures are not persisted as a dedicated event log.',
        'Failed metering writes with no durable recovery leave no usage row.',
        'Prompt content, transcripts, and credentials are never included.',
        'Support diagnostics are read-only; status/session mutations use M42 permissions.',
      ],
    };
  }
}
