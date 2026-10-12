import {
  AuthError,
  listSafeAuthSessionsForUser,
  revokeAllAuthSessionsForUser,
  revokeAuthSessionForUserById,
} from '@project/auth';
import {
  DevicesRepository,
  UsersRepository,
  type AppDatabase,
  type UserRow,
} from '@project/db';
import type { Logger } from '@project/telemetry';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import type { ApiQueueService } from '../../services/queue-service.js';
import { AdminAuditService } from '../admin/admin-audit-service.js';
import { createUsageMeteringService } from '../usage/create-usage-metering.js';
import type { AdminUserListQuery } from './admin-user-schemas.js';

export interface AdminUserManagementServiceDeps {
  readonly db: AppDatabase;
  readonly logger: Logger;
  readonly queueService?: ApiQueueService;
}

function toDirectoryUser(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    emailVerified: row.emailVerified,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDetailUser(row: UserRow) {
  return {
    ...toDirectoryUser(row),
    avatarUrl: row.avatarUrl,
  };
}

export class AdminUserManagementService {
  private readonly users: UsersRepository;
  private readonly devices: DevicesRepository;
  private readonly audit: AdminAuditService;
  private readonly logger: Logger;
  private readonly db: AppDatabase;
  private readonly queueService?: ApiQueueService;

  constructor(deps: AdminUserManagementServiceDeps) {
    this.db = deps.db;
    this.users = new UsersRepository(deps.db);
    this.devices = new DevicesRepository(deps.db);
    this.audit = new AdminAuditService(deps.db);
    this.logger = deps.logger;
    this.queueService = deps.queueService;
  }

  async listUsers(query: AdminUserListQuery) {
    const pageSize = query.pageSize;
    const offset = (query.page - 1) * pageSize;
    try {
      const result = await this.users.listForAdmin({
        query: query.q,
        status: query.status,
        sort: query.sort,
        limit: pageSize,
        offset,
      });
      return {
        users: result.users.map(toDirectoryUser),
        page: query.page,
        pageSize,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / pageSize)),
      };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async getUser(userId: string) {
    try {
      const row = await this.users.findActiveById(userId);
      if (!row) {
        throw new ApiError('NOT_FOUND', 'User not found.');
      }
      return toDetailUser(row);
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async setStatus(input: {
    readonly targetUserId: string;
    readonly actorUserId: string;
    readonly status: 'ACTIVE' | 'DISABLED';
    readonly expectedStatus: 'ACTIVE' | 'DISABLED';
    readonly revokeSessions: boolean;
    readonly requestId?: string | null;
  }) {
    if (input.targetUserId === input.actorUserId) {
      throw new ApiError('FORBIDDEN', 'Administrators cannot change their own account status.');
    }

    try {
      const row = await this.users.updateStatus(
        input.targetUserId,
        input.status,
        input.expectedStatus,
      );

      let revokedCount = 0;
      if (input.revokeSessions && input.status === 'DISABLED') {
        const revoked = await revokeAllAuthSessionsForUser(this.db, input.targetUserId);
        revokedCount = revoked.revokedCount;
      }

      await this.audit.record({
        action: 'admin.user.status.changed',
        targetType: 'user',
        actorUserId: input.actorUserId,
        targetId: input.targetUserId,
        requestId: input.requestId ?? null,
        metadata: {
          status: input.status,
          expectedStatus: input.expectedStatus,
          sessionsRevoked: revokedCount,
        },
      });

      this.logger.info('admin-user-status-changed', {
        targetUserId: input.targetUserId.slice(0, 8),
        status: input.status,
        sessionsRevoked: revokedCount,
      });

      return {
        user: toDetailUser(row),
        sessionsRevoked: revokedCount,
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'UserStatusConflictError') {
        throw new ApiError(
          'CONFLICT',
          'User status was updated concurrently. Reload and retry.',
        );
      }
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async listSessions(userId: string) {
    await this.requireExistingUser(userId);
    const sessions = await listSafeAuthSessionsForUser(this.db, userId);
    return {
      sessions: sessions.map((session) => ({
        id: session.id,
        createdAt: session.createdAt.toISOString(),
        updatedAt: session.updatedAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
      })),
    };
  }

  async revokeSession(input: {
    readonly targetUserId: string;
    readonly sessionId: string;
    readonly actorUserId: string;
    readonly requestId?: string | null;
  }) {
    await this.requireExistingUser(input.targetUserId);
    try {
      await revokeAuthSessionForUserById(this.db, input.targetUserId, input.sessionId);
    } catch (error) {
      if (error instanceof AuthError && error.code === 'NOT_FOUND') {
        throw new ApiError('NOT_FOUND', 'Session not found.');
      }
      throw error;
    }
    await this.audit.record({
      action: 'admin.user.sessions.revoked',
      targetType: 'user',
      actorUserId: input.actorUserId,
      targetId: input.targetUserId,
      requestId: input.requestId ?? null,
      metadata: { sessionId: input.sessionId, mode: 'single' },
    });
    return { revoked: true as const };
  }

  async revokeAllSessions(input: {
    readonly targetUserId: string;
    readonly actorUserId: string;
    readonly requestId?: string | null;
  }) {
    await this.requireExistingUser(input.targetUserId);
    const result = await revokeAllAuthSessionsForUser(this.db, input.targetUserId);
    await this.audit.record({
      action: 'admin.user.sessions.revoked',
      targetType: 'user',
      actorUserId: input.actorUserId,
      targetId: input.targetUserId,
      requestId: input.requestId ?? null,
      metadata: { mode: 'all', revokedCount: result.revokedCount },
    });
    return result;
  }

  async listDevices(userId: string) {
    await this.requireExistingUser(userId);
    try {
      const rows = await this.devices.listByOwner(userId);
      return {
        devices: rows.map((row) => ({
          id: row.id,
          name: row.name,
          platform: row.platform,
          appVersion: row.appVersion,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
          lastSeenAt: row.lastSeenAt ? row.lastSeenAt.toISOString() : null,
          revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
        })),
      };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async revokeDevice(input: {
    readonly targetUserId: string;
    readonly deviceId: string;
    readonly actorUserId: string;
    readonly requestId?: string | null;
  }) {
    await this.requireExistingUser(input.targetUserId);
    try {
      const row = await this.devices.revoke(input.targetUserId, input.deviceId);
      await this.audit.record({
        action: 'admin.user.device.revoked',
        targetType: 'user',
        actorUserId: input.actorUserId,
        targetId: input.targetUserId,
        requestId: input.requestId ?? null,
        metadata: { deviceId: input.deviceId },
      });
      return {
        device: {
          id: row.id,
          name: row.name,
          platform: row.platform,
          revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
        },
      };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async getUsageSummary(userId: string, range: { from: Date; to: Date }) {
    await this.requireExistingUser(userId);
    const metering = createUsageMeteringService({
      db: this.db,
      logger: this.logger,
      queueService: this.queueService,
    });
    return metering.getAccountSummary(userId, range);
  }

  private async requireExistingUser(userId: string): Promise<UserRow> {
    try {
      const row = await this.users.findActiveById(userId);
      if (!row) {
        throw new ApiError('NOT_FOUND', 'User not found.');
      }
      return row;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }
}

export function createAdminUserManagementService(
  deps: AdminUserManagementServiceDeps,
): AdminUserManagementService {
  return new AdminUserManagementService(deps);
}
