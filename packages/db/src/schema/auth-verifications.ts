import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Better Auth verification / password-reset token records.
 * Tokens expire; expired rows may be cleaned by a later worker job.
 */
export const authVerifications = pgTable(
  'auth_verifications',
  {
    id: uuid('id').primaryKey().notNull(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [index('auth_verifications_identifier_idx').on(table.identifier)],
);

export type AuthVerificationRow = typeof authVerifications.$inferSelect;
export type NewAuthVerificationRow = typeof authVerifications.$inferInsert;
