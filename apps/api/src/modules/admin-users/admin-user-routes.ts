import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { parseRequest } from '../../lib/validate.js';
import {
  requireAdminPermission,
  requireAdminPrincipal,
} from '../admin/require-admin.js';
import { createAdminUserManagementService } from './admin-user-management-service.js';
import {
  adminUserDeviceParamsSchema,
  adminUserIdParamSchema,
  adminUserListQuerySchema,
  adminUserSessionParamsSchema,
  adminUserStatusBodySchema,
  adminUserUsageQuerySchema,
} from './admin-user-schemas.js';

function resolveUsageRange(query: { from?: string; to?: string }): { from: Date; to: Date } {
  const to = query.to ? new Date(query.to) : new Date();
  const from = query.from
    ? new Date(query.from)
    : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { from, to };
}

export async function registerAdminUserManagementRoutes(app: FastifyInstance): Promise<void> {
  const service = createAdminUserManagementService({
    db: app.appContext.database.db,
    logger: app.appContext.logger,
    queueService: app.appContext.queueService,
  });

  app.get(
    '/admin/users',
    {
      schema: {
        tags: ['admin-users'],
        summary: 'Paginated administrative user directory',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('users:read')],
    },
    async (request) => {
      const query = parseRequest(adminUserListQuerySchema, request.query);
      return { data: await service.listUsers(query) };
    },
  );

  app.get(
    '/admin/users/:userId',
    {
      schema: {
        tags: ['admin-users'],
        summary: 'Get administrative account details',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('users:read')],
    },
    async (request) => {
      const params = parseRequest(adminUserIdParamSchema, request.params);
      return { data: { user: await service.getUser(params.userId) } };
    },
  );

  app.post(
    '/admin/users/:userId/status',
    {
      schema: {
        tags: ['admin-users'],
        summary: 'Activate or disable a customer account',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('users:manage')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(adminUserIdParamSchema, request.params);
      const body = parseRequest(adminUserStatusBodySchema, request.body);
      const result = await service.setStatus({
        targetUserId: params.userId,
        actorUserId: principal.userId,
        status: body.status,
        expectedStatus: body.expectedStatus,
        revokeSessions: body.revokeSessions,
        requestId: request.id,
      });
      return { data: result };
    },
  );

  app.get(
    '/admin/users/:userId/sessions',
    {
      schema: {
        tags: ['admin-users'],
        summary: 'List active sessions for a user (no tokens)',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('users:read')],
    },
    async (request) => {
      const params = parseRequest(adminUserIdParamSchema, request.params);
      return { data: await service.listSessions(params.userId) };
    },
  );

  app.delete(
    '/admin/users/:userId/sessions/:sessionId',
    {
      schema: {
        tags: ['admin-users'],
        summary: 'Revoke one session for a user',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('users:manage')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(adminUserSessionParamsSchema, request.params);
      return {
        data: await service.revokeSession({
          targetUserId: params.userId,
          sessionId: params.sessionId,
          actorUserId: principal.userId,
          requestId: request.id,
        }),
      };
    },
  );

  app.post(
    '/admin/users/:userId/sessions/revoke-all',
    {
      schema: {
        tags: ['admin-users'],
        summary: 'Revoke all sessions for a user',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('users:manage')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(adminUserIdParamSchema, request.params);
      return {
        data: await service.revokeAllSessions({
          targetUserId: params.userId,
          actorUserId: principal.userId,
          requestId: request.id,
        }),
      };
    },
  );

  app.get(
    '/admin/users/:userId/devices',
    {
      schema: {
        tags: ['admin-users'],
        summary: 'List devices registered to a user',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('devices:read')],
    },
    async (request) => {
      const params = parseRequest(adminUserIdParamSchema, request.params);
      return { data: await service.listDevices(params.userId) };
    },
  );

  app.post(
    '/admin/users/:userId/devices/:deviceId/revoke',
    {
      schema: {
        tags: ['admin-users'],
        summary: 'Revoke a device registration',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('devices:revoke')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(adminUserDeviceParamsSchema, request.params);
      return {
        data: await service.revokeDevice({
          targetUserId: params.userId,
          deviceId: params.deviceId,
          actorUserId: principal.userId,
          requestId: request.id,
        }),
      };
    },
  );

  app.get(
    '/admin/users/:userId/usage/summary',
    {
      schema: {
        tags: ['admin-users'],
        summary: 'Compact M37 usage summary for a user (not billing)',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('users:read')],
    },
    async (request) => {
      const params = parseRequest(adminUserIdParamSchema, request.params);
      const query = parseRequest(adminUserUsageQuerySchema, request.query);
      const range = resolveUsageRange(query);
      const summary = await service.getUsageSummary(params.userId, range);
      return {
        data: {
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          summary,
        },
      };
    },
  );
}
