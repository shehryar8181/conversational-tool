import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { parseRequest } from '../../lib/validate.js';
import {
  requireAdminPermission,
  requireAdminPrincipal,
} from '../admin/require-admin.js';
import { AdminSupportService } from './admin-support-service.js';
import { supportUserIdParamSchema } from './admin-support-schemas.js';

export async function registerAdminSupportRoutes(app: FastifyInstance): Promise<void> {
  const support = new AdminSupportService({
    db: app.appContext.database.db,
    logger: app.appContext.logger,
    queueService: app.appContext.queueService,
  });

  app.get(
    '/admin/support/users/:userId',
    {
      schema: {
        tags: ['admin-support'],
        summary: 'Account support diagnostics (minimal)',
        description:
          'Authorized support view: account status, safe session/device state, recent account security events, bounded usage summary. No tokens, prompts, or transcripts.',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('support:read')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(supportUserIdParamSchema, request.params);
      const diagnostics = await support.getAccountDiagnostics({
        targetUserId: params.userId,
        actorUserId: principal.userId,
        requestId: request.id,
        includeDevices: principal.permissions.includes('devices:read'),
      });
      return { data: diagnostics };
    },
  );
}
