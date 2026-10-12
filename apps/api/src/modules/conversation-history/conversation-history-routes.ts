import type { FastifyInstance } from 'fastify';

import { ApiError } from '../../errors/api-error.js';
import { requireAuthenticated } from '../../lib/require-auth.js';
import { parseRequest } from '../../lib/validate.js';
import {
  conversationSessionIdParamsSchema,
  endConversationSessionBodySchema,
  ensureConversationSessionBodySchema,
  listConversationHistoryQuerySchema,
  recordConversationTurnBodySchema,
} from './conversation-history-schemas.js';
import { ConversationHistoryService } from './conversation-history-service.js';

export async function registerConversationHistoryRoutes(app: FastifyInstance): Promise<void> {
  const service = new ConversationHistoryService(app.appContext.database.db);

  app.get(
    '/me/conversation-history',
    {
      schema: {
        tags: ['conversation-history'],
        summary: 'List conversation history',
        description:
          'Returns paginated historical conversations owned by the authenticated user (M31).',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const query = parseRequest(listConversationHistoryQuerySchema, request.query);
      const data = await service.listForUser(identity.userId, query);
      return { data };
    },
  );

  app.get(
    '/me/conversation-history/:sessionId',
    {
      schema: {
        tags: ['conversation-history'],
        summary: 'Get conversation history detail',
        description: 'Returns finalized turns for one owned historical conversation.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = parseRequest(conversationSessionIdParamsSchema, request.params);
      const session = await service.getDetailForUser(identity.userId, params.sessionId);
      return { data: { session } };
    },
  );

  app.post(
    '/me/conversation-history/sessions',
    {
      schema: {
        tags: ['conversation-history'],
        summary: 'Ensure conversation history session',
        description: 'Creates or returns the historical session row for an active conversation.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const body = parseRequest(ensureConversationSessionBodySchema, request.body);
      const session = await service.ensureSession(identity.userId, body);
      return { data: { session } };
    },
  );

  app.post(
    '/me/conversation-history/:sessionId/turns',
    {
      schema: {
        tags: ['conversation-history'],
        summary: 'Record finalized conversation turn',
        description:
          'Idempotently records a finalized question/answer pair for an owned conversation.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = parseRequest(conversationSessionIdParamsSchema, request.params);
      const body = parseRequest(recordConversationTurnBodySchema, request.body);
      const data = await service.recordTurn(identity.userId, params.sessionId, body);
      return { data };
    },
  );

  app.patch(
    '/me/conversation-history/:sessionId',
    {
      schema: {
        tags: ['conversation-history'],
        summary: 'End conversation history session',
        description: 'Marks an owned historical session as ended.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = parseRequest(conversationSessionIdParamsSchema, request.params);
      const body = parseRequest(endConversationSessionBodySchema, request.body ?? {});
      const session = await service.endSession(identity.userId, params.sessionId, body);
      return { data: { session } };
    },
  );

  app.delete(
    '/me/conversation-history/:sessionId',
    {
      schema: {
        tags: ['conversation-history'],
        summary: 'Delete conversation history entry',
        description: 'Soft-deletes one owned historical conversation and hides it from lists.',
      },
      preHandler: requireAuthenticated,
    },
    async (request) => {
      const identity = request.authIdentity;
      if (!identity) {
        throw new ApiError('UNAUTHENTICATED');
      }
      const params = parseRequest(conversationSessionIdParamsSchema, request.params);
      const result = await service.deleteSession(identity.userId, params.sessionId);
      return { data: result };
    },
  );
}
