import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { workspaceTypeEnum } from './enums.js';
import { users } from './users.js';

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').primaryKey().notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    type: workspaceTypeEnum('type').notNull(),
    /**
     * Owner of a PERSONAL workspace. Null for TEAM workspaces.
     * Partial unique index enforces at most one active personal workspace per user.
     */
    personalOwnerUserId: uuid('personal_owner_user_id'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('workspaces_slug_active_uidx')
      .on(table.slug)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('workspaces_personal_owner_active_uidx')
      .on(table.personalOwnerUserId)
      .where(
        sql`${table.personalOwnerUserId} is not null and ${table.deletedAt} is null and ${table.type} = 'PERSONAL'`,
      ),
    foreignKey({
      columns: [table.personalOwnerUserId],
      foreignColumns: [users.id],
      name: 'workspaces_personal_owner_user_id_fkey',
    })
      .onDelete('restrict')
      .onUpdate('cascade'),
    check(
      'workspaces_personal_owner_type_chk',
      sql`${table.personalOwnerUserId} is null or ${table.type} = 'PERSONAL'`,
    ),
  ],
);

export type WorkspaceRow = typeof workspaces.$inferSelect;
export type NewWorkspaceRow = typeof workspaces.$inferInsert;
