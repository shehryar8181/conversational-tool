import { and, asc, count, desc, eq, ilike, inArray, isNull, or, type SQL } from 'drizzle-orm';

import type { AppDatabase } from '../client/connection.js';
import type { TransactionClient } from '../client/transaction.js';
import { withTransaction } from '../client/transaction.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import { utcNow } from '../lib/timestamps.js';
import {
  conversationSessions,
  conversationTurns,
  type ConversationSessionRow,
  type ConversationTurnRow,
} from '../schema/conversation-sessions.js';

type DbExecutor = AppDatabase | TransactionClient;

const MAX_TITLE_LENGTH = 120;
const MAX_QUESTION_CHARS = 8_000;
const MAX_ANSWER_CHARS = 24_000;
/** Server-side bound for session detail payloads (M53). */
export const MAX_TURNS_PER_SESSION_DETAIL = 500;
/** Cap distinct turn-search session ids before applying session filters (M53). */
export const MAX_TURN_SEARCH_SESSION_MATCHES = 500;

export interface EnsureConversationSessionInput {
  readonly sessionId: string;
  readonly userId: string;
  readonly conversationMode?: string | null;
  readonly startedAt?: Date;
}

export interface RecordConversationTurnInput {
  readonly sessionId: string;
  readonly userId: string;
  readonly requestId: string;
  readonly turnId?: string;
  readonly questionText: string;
  readonly answerText: string | null;
  readonly conversationMode?: string | null;
  readonly requestKind?: string;
  readonly triggerType?: string | null;
  readonly automatic?: boolean;
  readonly completedAt?: Date;
}

export interface ListConversationSessionsInput {
  readonly userId: string;
  readonly query?: string;
  readonly limit: number;
  readonly offset: number;
}

export interface ListConversationSessionsResult {
  readonly sessions: readonly ConversationSessionRow[];
  readonly total: number;
}

function deriveTitle(questionText: string): string {
  const normalized = questionText.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return 'Conversation';
  }
  if (normalized.length <= MAX_TITLE_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`;
}

function truncateText(value: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) {
    return trimmed;
  }
  return trimmed.slice(0, max);
}

function notDeleted(): SQL {
  return isNull(conversationSessions.deletedAt);
}

export class ConversationHistoryRepository {
  constructor(private readonly db: DbExecutor) {}

  async ensureSession(input: EnsureConversationSessionInput): Promise<ConversationSessionRow> {
    const now = utcNow();
    const startedAt = input.startedAt ?? now;
    try {
      const existing = await this.findSessionForOwner(input.userId, input.sessionId);
      if (existing) {
        if (input.conversationMode && existing.conversationMode !== input.conversationMode) {
          const [updated] = await this.db
            .update(conversationSessions)
            .set({
              conversationMode: input.conversationMode,
              updatedAt: now,
              lastActivityAt: now,
            })
            .where(
              and(
                eq(conversationSessions.id, input.sessionId),
                eq(conversationSessions.userId, input.userId),
                notDeleted(),
              ),
            )
            .returning();
          return updated ?? existing;
        }
        return existing;
      }

      const [row] = await this.db
        .insert(conversationSessions)
        .values({
          id: input.sessionId,
          userId: input.userId,
          title: null,
          status: 'active',
          conversationMode: input.conversationMode ?? null,
          turnCount: 0,
          startedAt,
          endedAt: null,
          lastActivityAt: startedAt,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        })
        .onConflictDoNothing({ target: conversationSessions.id })
        .returning();

      if (row) {
        return row;
      }

      const raced = await this.findSessionForOwner(input.userId, input.sessionId);
      if (raced) {
        return raced;
      }

      // Primary key collision with another account's session (onConflictDoNothing).
      // Do not attach turns across owners and do not surface a 500 that implies existence details.
      throw new DatabaseError('NOT_FOUND', 'Conversation session not found.');
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async recordTurn(input: RecordConversationTurnInput): Promise<{
    readonly session: ConversationSessionRow;
    readonly turn: ConversationTurnRow;
    readonly created: boolean;
  }> {
    return withTransaction(this.db as AppDatabase, async (tx) => {
      const repo = new ConversationHistoryRepository(tx);
      const now = utcNow();
      const completedAt = input.completedAt ?? now;
      const questionText = truncateText(input.questionText, MAX_QUESTION_CHARS);
      const answerText =
        input.answerText === null || input.answerText === undefined
          ? null
          : truncateText(input.answerText, MAX_ANSWER_CHARS);

      if (!questionText) {
        throw new DatabaseError(
          'CONSTRAINT_VIOLATION',
          'Conversation turn requires finalized question text.',
        );
      }

      let session = await repo.ensureSession({
        sessionId: input.sessionId,
        userId: input.userId,
        conversationMode: input.conversationMode,
      });

      const [existingTurn] = await tx
        .select()
        .from(conversationTurns)
        .where(
          and(
            eq(conversationTurns.sessionId, input.sessionId),
            eq(conversationTurns.requestId, input.requestId),
          ),
        )
        .limit(1);

      if (existingTurn) {
        return { session, turn: existingTurn, created: false };
      }

      const turnIndex = session.turnCount;
      const turnId = input.turnId ?? createId();
      try {
        const [turn] = await tx
          .insert(conversationTurns)
          .values({
            id: turnId,
            sessionId: input.sessionId,
            userId: input.userId,
            requestId: input.requestId,
            turnIndex,
            questionText,
            answerText,
            conversationMode: input.conversationMode ?? session.conversationMode,
            requestKind: input.requestKind ?? 'assistance',
            triggerType: input.triggerType ?? null,
            automatic: input.automatic ?? false,
            completedAt,
            createdAt: now,
          })
          .returning();

        if (!turn) {
          throw new DatabaseError('UNKNOWN', 'Failed to insert conversation turn.');
        }

        const nextTitle = session.title ?? deriveTitle(questionText);
        const [updatedSession] = await tx
          .update(conversationSessions)
          .set({
            title: nextTitle,
            turnCount: session.turnCount + 1,
            conversationMode: input.conversationMode ?? session.conversationMode,
            lastActivityAt: completedAt,
            updatedAt: now,
            status: session.status === 'ended' ? 'ended' : 'active',
          })
          .where(
            and(
              eq(conversationSessions.id, input.sessionId),
              eq(conversationSessions.userId, input.userId),
              notDeleted(),
            ),
          )
          .returning();

        session = updatedSession ?? session;
        return { session, turn, created: true };
      } catch (error) {
        const mapped = mapDatabaseError(error);
        if (mapped.code === 'CONSTRAINT_VIOLATION') {
          const [raced] = await tx
            .select()
            .from(conversationTurns)
            .where(
              and(
                eq(conversationTurns.sessionId, input.sessionId),
                eq(conversationTurns.requestId, input.requestId),
              ),
            )
            .limit(1);
          if (raced) {
            return { session, turn: raced, created: false };
          }
        }
        throw mapped;
      }
    });
  }

  async endSession(
    userId: string,
    sessionId: string,
    endedAt: Date = utcNow(),
  ): Promise<ConversationSessionRow | null> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(conversationSessions)
        .set({
          status: 'ended',
          endedAt,
          updatedAt: now,
          lastActivityAt: endedAt,
        })
        .where(
          and(
            eq(conversationSessions.id, sessionId),
            eq(conversationSessions.userId, userId),
            notDeleted(),
          ),
        )
        .returning();
      return row ?? null;
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }

  async findSessionForOwner(
    userId: string,
    sessionId: string,
  ): Promise<ConversationSessionRow | null> {
    const [row] = await this.db
      .select()
      .from(conversationSessions)
      .where(
        and(
          eq(conversationSessions.id, sessionId),
          eq(conversationSessions.userId, userId),
          notDeleted(),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async listSessions(input: ListConversationSessionsInput): Promise<ListConversationSessionsResult> {
    const filters: SQL[] = [eq(conversationSessions.userId, input.userId), notDeleted()];
    const query = input.query?.trim();
    if (query) {
      const pattern = `%${query.replace(/[%_]/g, '\\$&')}%`;
      const matchingTurnSessions = await this.db
        .selectDistinct({ sessionId: conversationTurns.sessionId })
        .from(conversationTurns)
        .where(
          and(
            eq(conversationTurns.userId, input.userId),
            or(
              ilike(conversationTurns.questionText, pattern),
              ilike(conversationTurns.answerText, pattern),
            ),
          ),
        )
        .limit(MAX_TURN_SEARCH_SESSION_MATCHES);
      const turnSessionIds = matchingTurnSessions.map((row) => row.sessionId);
      const textMatch =
        turnSessionIds.length > 0
          ? or(
              ilike(conversationSessions.title, pattern),
              ilike(conversationSessions.conversationMode, pattern),
              inArray(conversationSessions.id, turnSessionIds),
            )
          : or(
              ilike(conversationSessions.title, pattern),
              ilike(conversationSessions.conversationMode, pattern),
            );
      if (textMatch) {
        filters.push(textMatch);
      }
    }

    const whereClause = and(...filters);

    const [totalRow] = await this.db
      .select({ value: count() })
      .from(conversationSessions)
      .where(whereClause);

    const sessions = await this.db
      .select()
      .from(conversationSessions)
      .where(whereClause)
      .orderBy(desc(conversationSessions.lastActivityAt), desc(conversationSessions.id))
      .limit(input.limit)
      .offset(input.offset);

    return {
      sessions,
      total: Number(totalRow?.value ?? 0),
    };
  }

  /**
   * List turns for an owned session.
   * When `ownershipVerified` is true, skips the redundant session lookup
   * (caller already confirmed ownership — e.g. getDetailForUser).
   */
  async listTurnsForSession(
    userId: string,
    sessionId: string,
    options?: { readonly ownershipVerified?: boolean; readonly limit?: number },
  ): Promise<readonly ConversationTurnRow[]> {
    if (!options?.ownershipVerified) {
      const session = await this.findSessionForOwner(userId, sessionId);
      if (!session) {
        return [];
      }
    }
    const limit = options?.limit ?? MAX_TURNS_PER_SESSION_DETAIL;
    return this.db
      .select()
      .from(conversationTurns)
      .where(
        and(eq(conversationTurns.sessionId, sessionId), eq(conversationTurns.userId, userId)),
      )
      .orderBy(asc(conversationTurns.turnIndex), asc(conversationTurns.createdAt))
      .limit(limit);
  }

  async softDeleteSession(userId: string, sessionId: string): Promise<boolean> {
    const now = utcNow();
    try {
      const [row] = await this.db
        .update(conversationSessions)
        .set({
          deletedAt: now,
          updatedAt: now,
          status: 'ended',
          endedAt: now,
        })
        .where(
          and(
            eq(conversationSessions.id, sessionId),
            eq(conversationSessions.userId, userId),
            notDeleted(),
          ),
        )
        .returning({ id: conversationSessions.id });
      return Boolean(row);
    } catch (error) {
      throw mapDatabaseError(error);
    }
  }
}
