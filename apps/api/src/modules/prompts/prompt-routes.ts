import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { parseRequest } from '../../lib/validate.js';
import {
  requireAdminPermission,
  requireAdminPrincipal,
} from '../admin/require-admin.js';
import { createPromptManagementService } from './prompt-management-service.js';
import {
  promptDraftBodySchema,
  promptKeyParamSchema,
  promptPreviewBodySchema,
  promptVersionIdParamSchema,
} from './prompt-schemas.js';

/** Soft refresh so sibling API processes pick up publishes without requiring restart. */
const PROMPT_RUNTIME_REFRESH_MS = 15_000;

export async function registerPromptManagementRoutes(app: FastifyInstance): Promise<void> {
  const service = createPromptManagementService({
    db: app.appContext.database.db,
    logger: app.appContext.logger,
  });
  await service.hydrateRuntime();

  const refreshTimer = setInterval(() => {
    void service.hydrateRuntime();
  }, PROMPT_RUNTIME_REFRESH_MS);
  refreshTimer.unref?.();
  app.addHook('onClose', async () => {
    clearInterval(refreshTimer);
  });

  app.get(
    '/admin/prompts',
    {
      schema: {
        tags: ['admin-prompts'],
        summary: 'List registered prompts and active versions',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('prompts:read')],
    },
    async () => ({ data: { prompts: service.listCatalog() } }),
  );

  app.get(
    '/admin/prompts/:promptKey',
    {
      schema: {
        tags: ['admin-prompts'],
        summary: 'Get prompt definition, default, and active content',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('prompts:read')],
    },
    async (request) => {
      const params = parseRequest(promptKeyParamSchema, request.params);
      return { data: service.getDefinition(params.promptKey) };
    },
  );

  app.get(
    '/admin/prompts/:promptKey/versions',
    {
      schema: {
        tags: ['admin-prompts'],
        summary: 'List prompt version history',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('prompts:read')],
    },
    async (request) => {
      const params = parseRequest(promptKeyParamSchema, request.params);
      const versions = await service.listVersions(params.promptKey);
      return { data: { versions } };
    },
  );

  app.put(
    '/admin/prompts/:promptKey/draft',
    {
      schema: {
        tags: ['admin-prompts'],
        summary: 'Create or update a draft prompt version',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('prompts:manage')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(promptKeyParamSchema, request.params);
      const body = parseRequest(promptDraftBodySchema, request.body);
      const draft = await service.saveDraft({
        promptKey: params.promptKey,
        content: body.content,
        actorUserId: principal.userId,
      });
      return { data: { draft } };
    },
  );

  app.post(
    '/admin/prompts/:promptKey/preview',
    {
      schema: {
        tags: ['admin-prompts'],
        summary: 'Render a draft with synthetic variables (does not publish)',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('prompts:read')],
    },
    async (request) => {
      const params = parseRequest(promptKeyParamSchema, request.params);
      const body = parseRequest(promptPreviewBodySchema, request.body);
      const preview = service.preview({
        promptKey: params.promptKey,
        content: body.content,
        variables: body.variables,
      });
      return { data: preview };
    },
  );

  app.post(
    '/admin/prompts/versions/:versionId/publish',
    {
      schema: {
        tags: ['admin-prompts'],
        summary: 'Publish a validated draft and activate it',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('prompts:manage')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(promptVersionIdParamSchema, request.params);
      const published = await service.publish({
        versionId: params.versionId,
        actorUserId: principal.userId,
      });
      return { data: { version: published } };
    },
  );

  app.post(
    '/admin/prompts/versions/:versionId/rollback',
    {
      schema: {
        tags: ['admin-prompts'],
        summary: 'Activate a previously published version',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('prompts:manage')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(promptVersionIdParamSchema, request.params);
      const version = await service.rollback({
        versionId: params.versionId,
        actorUserId: principal.userId,
      });
      return { data: { version } };
    },
  );

  app.post(
    '/admin/prompts/:promptKey/restore-default',
    {
      schema: {
        tags: ['admin-prompts'],
        summary: 'Clear the runtime override and restore the source-controlled default',
      },
      preHandler: [requireAdminPrincipal, requireAdminPermission('prompts:manage')],
    },
    async (request) => {
      const principal = request.adminPrincipal;
      if (!principal) {
        throw new ApiError('FORBIDDEN');
      }
      const params = parseRequest(promptKeyParamSchema, request.params);
      const definition = await service.restoreDefault({
        promptKey: params.promptKey,
        actorUserId: principal.userId,
      });
      return { data: definition };
    },
  );
}
