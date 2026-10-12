import { sql } from 'drizzle-orm';
import { boolean, pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

import { userStatusEnum } from './enums.js';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().notNull(),
    email: varchar('email', { length: 320 }).notNull(),
    displayName: varchar('display_name', { length: 120 }),
    avatarUrl: varchar('avatar_url', { length: 2048 }),
    emailVerified: boolean('email_verified').notNull().default(false),
    status: userStatusEnum('status').notNull().default('ACTIVE'),
    /**
     * M52 — explicit product analytics consent. Defaults OFF.
     * Distinct from AI personalization (M19) and operational telemetry (M51).
     */
    productAnalyticsEnabled: boolean('product_analytics_enabled').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    // Unique among active (non-soft-deleted) accounts only.
    uniqueIndex('users_email_active_uidx')
      .on(table.email)
      .where(sql`${table.deletedAt} is null`),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
