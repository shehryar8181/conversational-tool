import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { parseRequest } from '../../lib/validate.js';
import {
  requireAdminPermission,
  requireAdminPrincipal,
} from '../admin/require-admin.js';
import {
  publishRoutingPolicyBodySchema,
  routingOperationParamSchema,
} from './model-routing-schemas.js';

export async function registerModelRoutingRoutes(app: FastifyInstance): Promise<void> {
  const service = app.appContext.modelRouting;
  if (!service) {
    throw new Error('Model routing service is not configured on app context.');
  }

  app.get(
    '/admin/models',
    {
      schema: {
        tags: ['admin-models'],
        summary: 'List approved AI models and capabilities',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('models:read')],
    },
    async () => ({
      data: {
        models: service.listCatalog(),
        operations: service.listOperations(),
      },
    }),
  );

  app.get(
    '/admin/models/routing',
    {
      schema: {
        tags: ['admin-models'],
        summary: 'List effective model routing policies',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('models:read')],
    },
    async () => ({ data: { policies: service.listPolicies() } }),
  );

  app.get(
    '/admin/models/routing/:operation',
    {
      schema: {
        tags: ['admin-models'],
        summary: 'Get effective routing policy for an operation',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('models:read')],
    },
    async (request) => {
      const params = parseRequest(routingOperationParamSchema, request.params);
      return { data: service.getPolicy(params.operation) };
    },
  );

  app.put(
    '/admin/models/routing/:operation',
    {
      schema: {
        tags: ['admin-models'],
        summary: 'Publish a validated routing policy override',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('models:manage')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(routingOperationParamSchema, request.params);
      const body = parseRequest(publishRoutingPolicyBodySchema, request.body);
      const policy = await service.publishOverride({
        operation: params.operation,
        primaryModelId: body.primaryModelId,
        fallbackModelIds: body.fallbackModelIds,
        allowFallback: body.allowFallback,
        expectedRevision: body.expectedRevision,
        actorUserId: principal.userId,
      });
      return { data: policy };
    },
  );

  app.delete(
    '/admin/models/routing/:operation',
    {
      schema: {
        tags: ['admin-models'],
        summary: 'Restore source-controlled default routing for an operation',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('models:manage')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(routingOperationParamSchema, request.params);
      const policy = await service.restoreDefault(params.operation, principal.userId);
      return { data: policy };
    },
  );
}
