import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * Durable conversation-history session (M31).
 * Identity matches the desktop M30 `conversationSessionId` when recorded by the client.
 * Distinct from auth_sessions and realtime connection ids.
 */
export const conversationSessions = pgTable(
  'conversation_sessions',
  {
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** Derived or explicit display label — never an AI-generated title. */
    title: varchar('title', { length: 200 }),
    /** active | ended */
    status: varchar('status', { length: 32 }).notNull().default('active'),
    /** Last known conversation mode snapshot (may be null for legacy/incomplete rows). */
    conversationMode: varchar('conversation_mode', { length: 64 }),
    turnCount: integer('turn_count').notNull().default(0),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true, mode: 'date' }),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    index('conversation_sessions_user_activity_idx').on(table.userId, table.lastActivityAt),
    index('conversation_sessions_user_id_idx').on(table.userId),
    uniqueIndex('conversation_sessions_user_id_id_uidx').on(table.userId, table.id),
  ],
);

export type ConversationSessionRow = typeof conversationSessions.$inferSelect;
export type NewConversationSessionRow = typeof conversationSessions.$inferInsert;

/**
 * Finalized conversation turn for historical review (M31).
 * Stores question + completed answer text only — no audio, screenshots, or raw provider payloads.
 */
export const conversationTurns = pgTable(
  'conversation_turns',
  {
    id: uuid('id').primaryKey().notNull(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => conversationSessions.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    /** Assistance / vision request id used for idempotent upserts. */
    requestId: uuid('request_id').notNull(),
    turnIndex: integer('turn_index').notNull(),
    questionText: text('question_text').notNull(),
    answerText: text('answer_text'),
    conversationMode: varchar('conversation_mode', { length: 64 }),
    /** assistance | vision | screen_coding | screen_debugging */
    requestKind: varchar('request_kind', { length: 64 }).notNull().default('assistance'),
    triggerType: varchar('trigger_type', { length: 64 }),
    automatic: boolean('automatic').notNull().default(false),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('conversation_turns_session_request_uidx').on(table.sessionId, table.requestId),
    uniqueIndex('conversation_turns_session_index_uidx').on(table.sessionId, table.turnIndex),
    index('conversation_turns_session_id_idx').on(table.sessionId),
    index('conversation_turns_user_id_idx').on(table.userId),
  ],
);

export type ConversationTurnRow = typeof conversationTurns.$inferSelect;
export type NewConversationTurnRow = typeof conversationTurns.$inferInsert;
