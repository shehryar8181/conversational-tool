import type { FastifyInstance } from 'fastify';

import { parseRequest } from '../../lib/validate.js';
import { AdminAuditService } from './admin-audit-service.js';
import {
  adminAuditIdParamSchema,
  adminAuditListQuerySchema,
  resolveAuditListRange,
} from './admin-audit-schemas.js';
import { requireAdminPermission, requireAdminPrincipal } from './require-admin.js';

export async function registerAdminAuditRoutes(app: FastifyInstance): Promise<void> {
  const service = new AdminAuditService(app.appContext.database.db);

  app.get(
    '/admin/audit/events',
    {
      schema: {
        tags: ['admin-audit'],
        summary: 'Search administrative audit events',
        description:
          'Paginated, bounded audit history. Append-only records; no secrets or prompt bodies.',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('audit:read')],
    },
    async (request) => {
      const query = parseRequest(adminAuditListQuerySchema, request.query);
      const range = resolveAuditListRange(query);
      const pageSize = query.pageSize;
      const offset = (query.page - 1) * pageSize;
      const result =
        query.view === 'security'
          ? await service.searchSecurityEvents({
              from: range.from,
              to: range.to,
              action: query.action,
              actorUserId: query.actorUserId,
              targetType: query.targetType,
              targetId: query.targetId,
              limit: pageSize,
              offset,
            })
          : await service.search({
              from: range.from,
              to: range.to,
              action: query.action,
              actorUserId: query.actorUserId,
              targetType: query.targetType,
              targetId: query.targetId,
              limit: pageSize,
              offset,
            });

      return {
        data: {
          from: range.from?.toISOString() ?? null,
          to: range.to?.toISOString() ?? null,
          interval: range.from && range.to ? '[from, to)' : null,
          view: query.view,
          page: query.page,
          pageSize,
          total: result.total,
          totalPages: Math.max(1, Math.ceil(result.total / pageSize)),
          events: result.events,
          note: 'Application-level append-only audit trail. Not cryptographically tamper-evident.',
        },
      };
    },
  );

  app.get(
    '/admin/audit/events/:eventId',
    {
      schema: {
        tags: ['admin-audit'],
        summary: 'Get a single audit event',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('audit:read')],
    },
    async (request) => {
      const params = parseRequest(adminAuditIdParamSchema, request.params);
      const event = await service.getById(params.eventId);
      return { data: { event } };
    },
  );
}
