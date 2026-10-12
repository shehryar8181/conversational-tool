import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import {
  requestPrivacyDeletionSchema,
  requestPrivacyExportSchema,
} from './privacy-schemas.js';
import { PrivacyService } from './privacy-service.js';

export async function registerPrivacyRoutes(app: FastifyInstance): Promise<void> {
  const service = new PrivacyService(app.appContext.database.db, app.appContext.queueService);

  app.get(
    '/me/privacy',
    {
      schema: {
        tags: ['privacy'],
        summary: 'Privacy data overview',
        description: 'Returns supported data categories and documented retention/deletion limitations.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      if (!request.authIdentity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      return { data: service.getOverview() };
    },
  );

  app.get(
    '/me/privacy/export',
    {
      schema: {
        tags: ['privacy'],
        summary: 'Get active privacy export status',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const status = await service.getExportStatus(identity.userId);
      return { data: status };
    },
  );

  app.post(
    '/me/privacy/export',
    {
      schema: {
        tags: ['privacy'],
        summary: 'Request a privacy data export',
        description: 'Creates a durable export request. Download is available only after generation completes.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      parseRequest(requestPrivacyExportSchema, request.body);
      const status = await service.requestExport(identity.userId);
      return { data: status };
    },
  );

  app.get(
    '/me/privacy/export/:exportId/download',
    {
      schema: {
        tags: ['privacy'],
        summary: 'Download a ready privacy export',
        description: 'Authenticated, ownership-scoped download. Does not email the artifact.',
      },
      preHandler: requireAuthenticated,
    },
    async (request, reply) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = request.params as { exportId?: string };
      if (!params.exportId) {
        throw new ApiError('VALIDATION_ERROR', 'Export id is required.');
      }
      const file = await service.downloadExport(identity.userId, params.exportId);
      return reply
        .header('Content-Type', file.contentType)
        .header('Content-Disposition', `attachment; filename="${file.filename}"`)
        .header('Cache-Control', 'no-store')
        .send(file.body);
    },
  );

  app.get(
    '/me/privacy/deletion',
    {
      schema: {
        tags: ['privacy'],
        summary: 'Get account deletion status',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const status = await service.getDeletionStatus(identity.userId);
      return { data: status };
    },
  );

  app.post(
    '/me/privacy/deletion',
    {
      schema: {
        tags: ['privacy'],
        summary: 'Request account deletion',
        description:
          'Requires explicit confirmation. Immediately freezes the account and queues durable purge phases.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const body = parseRequest(requestPrivacyDeletionSchema, request.body);
      const status = await service.requestDeletion(identity.userId, body);
      return { data: status };
    },
  );
}
