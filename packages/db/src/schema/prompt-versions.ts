import {
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  index,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * M40 — immutable published prompt versions + editable drafts.
 * Prompt identity keys are owned by the source-controlled @project/prompts registry.
 */
export const promptVersions = pgTable(
  'prompt_versions',
  {
    id: uuid('id').primaryKey().notNull(),
    promptKey: varchar('prompt_key', { length: 96 }).notNull(),
    versionNumber: integer('version_number').notNull(),
    /** draft | published */
    status: varchar('status', { length: 16 }).notNull(),
    content: text('content').notNull(),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    publishedByUserId: uuid('published_by_user_id').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('prompt_versions_key_number_uidx').on(table.promptKey, table.versionNumber),
    index('prompt_versions_key_status_idx').on(table.promptKey, table.status),
  ],
);

/** One active published override per prompt key (source defaults apply when absent). */
export const promptActiveVersions = pgTable('prompt_active_versions', {
  promptKey: varchar('prompt_key', { length: 96 }).primaryKey().notNull(),
  versionId: uuid('version_id')
    .notNull()
    .references(() => promptVersions.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
  updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
    onUpdate: 'cascade',
  }),
});

export type PromptVersionRow = typeof promptVersions.$inferSelect;
export type NewPromptVersionRow = typeof promptVersions.$inferInsert;
export type PromptActiveVersionRow = typeof promptActiveVersions.$inferSelect;
