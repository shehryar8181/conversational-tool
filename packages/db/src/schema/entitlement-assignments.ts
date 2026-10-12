import { index, pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * M38 — maps an authenticated user to a controlled entitlement policy key.
 * Policy definitions live in the server-side catalog, not in this table.
 */
export const entitlementAssignments = pgTable(
  'entitlement_assignments',
  {
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    policyKey: varchar('policy_key', { length: 64 }).notNull(),
    source: varchar('source', { length: 64 }).notNull().default('system'),
    effectiveFrom: timestamp('effective_from', { withTimezone: true, mode: 'date' }).notNull(),
    effectiveTo: timestamp('effective_to', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  (table) => [
    uniqueIndex('entitlement_assignments_user_uidx').on(table.userId),
    index('entitlement_assignments_policy_idx').on(table.policyKey),
  ],
);

export type EntitlementAssignmentRow = typeof entitlementAssignments.$inferSelect;
export type NewEntitlementAssignmentRow = typeof entitlementAssignments.$inferInsert;
