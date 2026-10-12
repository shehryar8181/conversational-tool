import {
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * M38 — one reservation per actual AI provider attempt.
 * Counts against configured quotas until finalized, released, or left uncertain.
 * No prompts, transcripts, or secrets.
 */
export const aiQuotaReservations = pgTable(
  'ai_quota_reservations',
  {
    id: uuid('id').primaryKey().notNull(),
    attemptId: uuid('attempt_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    policyKey: varchar('policy_key', { length: 64 }).notNull(),
    feature: varchar('feature', { length: 64 }).notNull(),
    operation: varchar('operation', { length: 64 }).notNull(),
    /** reserved | in_flight | finalized | released | uncertain */
    status: varchar('status', { length: 32 }).notNull(),
    windowStart: timestamp('window_start', { withTimezone: true, mode: 'date' }).notNull(),
    windowEnd: timestamp('window_end', { withTimezone: true, mode: 'date' }).notNull(),
    reservedRequests: integer('reserved_requests').notNull().default(1),
    reservedOutputTokens: integer('reserved_output_tokens'),
    finalizedRequests: integer('finalized_requests'),
    finalizedInputTokens: integer('finalized_input_tokens'),
    finalizedOutputTokens: integer('finalized_output_tokens'),
    finalizedTotalTokens: integer('finalized_total_tokens'),
    measurementSource: varchar('measurement_source', { length: 32 }),
    outcome: varchar('outcome', { length: 32 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    finalizedAt: timestamp('finalized_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('ai_quota_reservations_attempt_uidx').on(table.attemptId),
    index('ai_quota_reservations_user_window_idx').on(
      table.userId,
      table.windowStart,
      table.windowEnd,
    ),
    index('ai_quota_reservations_user_status_idx').on(table.userId, table.status),
  ],
);

export type AiQuotaReservationRow = typeof aiQuotaReservations.$inferSelect;
export type NewAiQuotaReservationRow = typeof aiQuotaReservations.$inferInsert;
