import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * Durable customer data-export requests (M50).
 * Artifact JSON is account-scoped allowlisted data only — never secrets.
 */
export const privacyExportRequests = pgTable(
  'privacy_export_requests',
  {
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 32 }).notNull(),
    schemaVersion: varchar('schema_version', { length: 16 }).notNull(),
    cutoffAt: timestamp('cutoff_at', { withTimezone: true, mode: 'date' }).notNull(),
    /** Serialized export JSON when status=ready; cleared on expiry. */
    artifactJson: text('artifact_json'),
    artifactBytes: integer('artifact_bytes'),
    categoriesJson: jsonb('categories_json').$type<Record<string, string>>().notNull(),
    errorCode: varchar('error_code', { length: 64 }),
    errorMessage: varchar('error_message', { length: 500 }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    // At most one in-flight/ready export per user.
    uniqueIndex('privacy_export_requests_user_active_uidx')
      .on(table.userId)
      .where(sql`${table.status} in ('requested', 'processing', 'ready')`),
    index('privacy_export_requests_user_id_idx').on(table.userId),
    index('privacy_export_requests_expires_at_idx').on(table.expiresAt),
  ],
);

/**
 * Durable account-deletion requests (M50).
 * Completion requires all mandatory phases — not merely soft-deleting the user row.
 */
export const privacyDeletionRequests = pgTable(
  'privacy_deletion_requests',
  {
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 32 }).notNull(),
    phase: varchar('phase', { length: 64 }).notNull(),
    phasesJson: jsonb('phases_json').$type<Record<string, string>>().notNull(),
    errorCode: varchar('error_code', { length: 64 }),
    errorMessage: varchar('error_message', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('privacy_deletion_requests_user_active_uidx')
      .on(table.userId)
      .where(sql`${table.status} in ('requested', 'processing')`),
    index('privacy_deletion_requests_user_id_idx').on(table.userId),
    index('privacy_deletion_requests_status_idx').on(table.status),
  ],
);

export type PrivacyExportRequestRow = typeof privacyExportRequests.$inferSelect;
export type NewPrivacyExportRequestRow = typeof privacyExportRequests.$inferInsert;
export type PrivacyDeletionRequestRow = typeof privacyDeletionRequests.$inferSelect;
export type NewPrivacyDeletionRequestRow = typeof privacyDeletionRequests.$inferInsert;
