import { index, pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * M60 — local authoritative view of a Paddle subscription for one account.
 * Provider status is stored separately from derived entitlement decisions.
 */
export const paddleSubscriptions = pgTable(
  'paddle_subscriptions',
  {
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    paddleSubscriptionId: varchar('paddle_subscription_id', { length: 128 }).notNull(),
    paddleCustomerId: varchar('paddle_customer_id', { length: 128 }).notNull(),
    planId: varchar('plan_id', { length: 64 }).notNull(),
    paddlePriceId: varchar('paddle_price_id', { length: 128 }),
    status: varchar('status', { length: 32 }).notNull(),
    nextBilledAt: timestamp('next_billed_at', { withTimezone: true, mode: 'date' }),
    currentPeriodStartsAt: timestamp('current_period_starts_at', {
      withTimezone: true,
      mode: 'date',
    }),
    currentPeriodEndsAt: timestamp('current_period_ends_at', {
      withTimezone: true,
      mode: 'date',
    }),
    scheduledChangeAction: varchar('scheduled_change_action', { length: 64 }),
    scheduledChangeEffectiveAt: timestamp('scheduled_change_effective_at', {
      withTimezone: true,
      mode: 'date',
    }),
    canceledAt: timestamp('canceled_at', { withTimezone: true, mode: 'date' }),
    pausedAt: timestamp('paused_at', { withTimezone: true, mode: 'date' }),
    /** Last applied provider event occurrence time (ordering guard). */
    lastEventOccurredAt: timestamp('last_event_occurred_at', {
      withTimezone: true,
      mode: 'date',
    }),
    lastEventId: varchar('last_event_id', { length: 128 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('paddle_subscriptions_provider_uidx').on(table.paddleSubscriptionId),
    index('paddle_subscriptions_user_idx').on(table.userId),
    index('paddle_subscriptions_customer_idx').on(table.paddleCustomerId),
  ],
);

export type PaddleSubscriptionRow = typeof paddleSubscriptions.$inferSelect;
export type NewPaddleSubscriptionRow = typeof paddleSubscriptions.$inferInsert;
