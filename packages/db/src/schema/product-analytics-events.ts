import {
  index,
  jsonb,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * First-party product analytics events (M52).
 * Only allowlisted, validated properties — never prompts, transcripts, or PII.
 */
export const productAnalyticsEvents = pgTable(
  'product_analytics_events',
  {
    /** Client-generated UUID for idempotent ingestion. */
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    eventName: varchar('event_name', { length: 64 }).notNull(),
    schemaVersion: varchar('schema_version', { length: 16 }).notNull(),
    surface: varchar('surface', { length: 16 }).notNull(),
    /** Validated, event-specific properties only. */
    propertiesJson: jsonb('properties_json').$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    index('product_analytics_events_user_id_idx').on(table.userId),
    index('product_analytics_events_occurred_at_idx').on(table.occurredAt),
    index('product_analytics_events_name_occurred_idx').on(table.eventName, table.occurredAt),
    /** Supports hasFeatureEvent / per-user event-name lookups on the AI hot path (M53). */
    index('product_analytics_events_user_name_idx').on(table.userId, table.eventName),
    uniqueIndex('product_analytics_events_id_uidx').on(table.id),
  ],
);

export type ProductAnalyticsEventRow = typeof productAnalyticsEvents.$inferSelect;
export type NewProductAnalyticsEventRow = typeof productAnalyticsEvents.$inferInsert;
