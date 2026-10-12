import {
  boolean,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * M41 — per-operation routing overrides.
 * Missing rows mean source-controlled defaults from @project/models apply.
 */
export const modelRoutingOverrides = pgTable('model_routing_overrides', {
  operation: varchar('operation', { length: 64 }).primaryKey().notNull(),
  primaryModelId: varchar('primary_model_id', { length: 96 }).notNull(),
  /** Ordered internal model ids (json string array). */
  fallbackModelIds: jsonb('fallback_model_ids').$type<string[]>().notNull(),
  allowFallback: boolean('allow_fallback').notNull(),
  revision: integer('revision').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
  updatedByUserId: uuid('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
    onUpdate: 'cascade',
  }),
});

export type ModelRoutingOverrideRow = typeof modelRoutingOverrides.$inferSelect;
export type NewModelRoutingOverrideRow = typeof modelRoutingOverrides.$inferInsert;
