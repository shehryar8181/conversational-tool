import {
  ConversationHistoryRepository,
  type AppDatabase,
  type ConversationSessionRow,
  type ConversationTurnRow,
} from '@project/db';

import { ApiError } from '../../errors/api-error.js';
import { mapDatabaseErrorToApi } from '../../lib/map-database-error.js';
import type {
  ConversationHistorySessionDetail,
  ConversationHistorySessionSummary,
  ConversationHistoryTurn,
  EndConversationSessionBody,
  EnsureConversationSessionBody,
  ListConversationHistoryQuery,
  RecordConversationTurnBody,
} from './conversation-history-schemas.js';

function toSummary(row: ConversationSessionRow): ConversationHistorySessionSummary {
  return {
    id: row.id,
    title: row.title?.trim() || 'Conversation',
    status: row.status,
    conversationMode: row.conversationMode,
    turnCount: row.turnCount,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    lastActivityAt: row.lastActivityAt.toISOString(),
  };
}

function toTurn(row: ConversationTurnRow): ConversationHistoryTurn {
  return {
    id: row.id,
    requestId: row.requestId,
    turnIndex: row.turnIndex,
    questionText: row.questionText,
    answerText: row.answerText,
    conversationMode: row.conversationMode,
    requestKind: row.requestKind,
    triggerType: row.triggerType,
    automatic: row.automatic,
    completedAt: row.completedAt.toISOString(),
  };
}

export class ConversationHistoryService {
  constructor(private readonly db: AppDatabase) {}

  async listForUser(
    userId: string,
    query: ListConversationHistoryQuery,
  ): Promise<{
    readonly sessions: readonly ConversationHistorySessionSummary[];
    readonly page: number;
    readonly pageSize: number;
    readonly total: number;
  }> {
    try {
      const repo = new ConversationHistoryRepository(this.db);
      const offset = (query.page - 1) * query.pageSize;
      const result = await repo.listSessions({
        userId,
        query: query.q,
        limit: query.pageSize,
        offset,
      });
      return {
        sessions: result.sessions.map(toSummary),
        page: query.page,
        pageSize: query.pageSize,
        total: result.total,
      };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async getDetailForUser(
    userId: string,
    sessionId: string,
  ): Promise<ConversationHistorySessionDetail> {
    try {
      const repo = new ConversationHistoryRepository(this.db);
      const session = await repo.findSessionForOwner(userId, sessionId);
      if (!session) {
        throw new ApiError('NOT_FOUND');
      }
      const turns = await repo.listTurnsForSession(userId, sessionId, {
        ownershipVerified: true,
      });
      return {
        ...toSummary(session),
        turns: turns.map(toTurn),
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async ensureSession(
    userId: string,
    body: EnsureConversationSessionBody,
  ): Promise<ConversationHistorySessionSummary> {
    try {
      const repo = new ConversationHistoryRepository(this.db);
      const row = await repo.ensureSession({
        sessionId: body.sessionId,
        userId,
        conversationMode: body.conversationMode,
        startedAt: body.startedAt ? new Date(body.startedAt) : undefined,
      });
      return toSummary(row);
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async endSession(
    userId: string,
    sessionId: string,
    body: EndConversationSessionBody,
  ): Promise<ConversationHistorySessionSummary> {
    try {
      const repo = new ConversationHistoryRepository(this.db);
      const row = await repo.endSession(
        userId,
        sessionId,
        body.endedAt ? new Date(body.endedAt) : undefined,
      );
      if (!row) {
        throw new ApiError('NOT_FOUND');
      }
      return toSummary(row);
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }

  async recordTurn(
    userId: string,
    sessionId: string,
    body: RecordConversationTurnBody,
  ): Promise<{
    readonly session: ConversationHistorySessionSummary;
    readonly turn: ConversationHistoryTurn;
    readonly created: boolean;
  }> {
    try {
      const repo = new ConversationHistoryRepository(this.db);
      const result = await repo.recordTurn({
        sessionId,
        userId,
        requestId: body.requestId,
        turnId: body.turnId,
        questionText: body.questionText,
        answerText: body.answerText,
        conversationMode: body.conversationMode,
        requestKind: body.requestKind,
        triggerType: body.triggerType,
        automatic: body.automatic,
        completedAt: body.completedAt ? new Date(body.completedAt) : undefined,
      });
      return {
        session: toSummary(result.session),
        turn: toTurn(result.turn),
        created: result.created,
      };
    } catch (error) {
      throw mapDatabaseErrorToApi(error);
    }
  }

  async deleteSession(
    userId: string,
    sessionId: string,
  ): Promise<{ readonly deleted: boolean }> {
    try {
      const repo = new ConversationHistoryRepository(this.db);
      const deleted = await repo.softDeleteSession(userId, sessionId);
      if (!deleted) {
        throw new ApiError('NOT_FOUND');
      }
      return { deleted: true };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw mapDatabaseErrorToApi(error);
    }
  }
}
