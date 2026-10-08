import { bigint, integer, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/**
 * Better Auth database-backed rate-limit counters.
 * Prefer this over process memory so multiple API instances share limits.
 */
export const authRateLimits = pgTable(
  'auth_rate_limits',
  {
    id: uuid('id').primaryKey().notNull(),
    key: text('key').notNull(),
    count: integer('count').notNull(),
    lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
  },
  (table) => [uniqueIndex('auth_rate_limits_key_uidx').on(table.key)],
);

export type AuthRateLimitRow = typeof authRateLimits.$inferSelect;
export type NewAuthRateLimitRow = typeof authRateLimits.$inferInsert;
