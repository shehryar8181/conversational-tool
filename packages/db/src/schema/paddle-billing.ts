import { index, pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * M59 — local checkout attempt correlated with a server-created Paddle transaction.
 * Does not store raw provider payloads, prices invented by the client, or entitlements.
 */
export const paddleCheckoutAttempts = pgTable(
  'paddle_checkout_attempts',
  {
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    planId: varchar('plan_id', { length: 64 }).notNull(),
    paddlePriceId: varchar('paddle_price_id', { length: 128 }).notNull(),
    paddleTransactionId: varchar('paddle_transaction_id', { length: 128 }),
    /**
     * pending_provider | provider_created | provider_uncertain | failed | completed | canceled
     */
    status: varchar('status', { length: 32 }).notNull(),
    failureCode: varchar('failure_code', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    index('paddle_checkout_attempts_user_idx').on(table.userId),
    index('paddle_checkout_attempts_user_plan_idx').on(table.userId, table.planId),
    uniqueIndex('paddle_checkout_attempts_txn_uidx').on(table.paddleTransactionId),
  ],
);

/**
 * M59 — durable verified Paddle webhook events (deduplicated by provider event id).
 * Stores only normalized correlation fields — not the raw webhook body.
 */
export const paddleWebhookEvents = pgTable(
  'paddle_webhook_events',
  {
    id: uuid('id').primaryKey().notNull(),
    paddleEventId: varchar('paddle_event_id', { length: 128 }).notNull(),
    eventType: varchar('event_type', { length: 128 }).notNull(),
    paddleTransactionId: varchar('paddle_transaction_id', { length: 128 }),
    checkoutAttemptId: uuid('checkout_attempt_id').references(() => paddleCheckoutAttempts.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    /**
     * received | processed | ignored | failed
     */
    processingStatus: varchar('processing_status', { length: 32 }).notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('paddle_webhook_events_event_uidx').on(table.paddleEventId),
    index('paddle_webhook_events_txn_idx').on(table.paddleTransactionId),
    index('paddle_webhook_events_attempt_idx').on(table.checkoutAttemptId),
  ],
);

export type PaddleCheckoutAttemptRow = typeof paddleCheckoutAttempts.$inferSelect;
export type NewPaddleCheckoutAttemptRow = typeof paddleCheckoutAttempts.$inferInsert;
export type PaddleWebhookEventRow = typeof paddleWebhookEvents.$inferSelect;
export type NewPaddleWebhookEventRow = typeof paddleWebhookEvents.$inferInsert;
