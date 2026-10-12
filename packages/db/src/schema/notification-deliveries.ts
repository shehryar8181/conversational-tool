import {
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
 * M47 — durable email/notification delivery intents (outbox).
 * Variables may include action URLs with tokens — never log variablesJson.
 */
export const notificationDeliveries = pgTable(
  'notification_deliveries',
  {
    id: uuid('id').primaryKey().notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    notificationType: varchar('notification_type', { length: 64 }).notNull(),
    channel: varchar('channel', { length: 16 }).notNull(),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    recipientEmail: varchar('recipient_email', { length: 320 }).notNull(),
    status: varchar('status', { length: 32 }).notNull(),
    attemptCount: integer('attempt_count').notNull(),
    maxAttempts: integer('max_attempts').notNull(),
    templateId: varchar('template_id', { length: 96 }).notNull(),
    templateVersion: varchar('template_version', { length: 32 }).notNull(),
    variablesJson: text('variables_json').notNull(),
    provider: varchar('provider', { length: 64 }),
    providerMessageId: varchar('provider_message_id', { length: 191 }),
    errorCategory: varchar('error_category', { length: 64 }),
    correlationId: varchar('correlation_id', { length: 128 }),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('notification_deliveries_idempotency_uidx').on(table.idempotencyKey),
    index('notification_deliveries_status_next_idx').on(table.status, table.nextAttemptAt),
    index('notification_deliveries_user_created_idx').on(table.userId, table.createdAt),
  ],
);

export type NotificationDeliveryRow = typeof notificationDeliveries.$inferSelect;
export type NewNotificationDeliveryRow = typeof notificationDeliveries.$inferInsert;
