import { index, pgTable, timestamp, unique, uuid, varchar } from 'drizzle-orm/pg-core';

import { devicePlatformEnum } from './enums.js';
import { users } from './users.js';

/**
 * Registered client installations for a user.
 * client_instance_id is an installation identifier, not an authentication secret.
 */
export const devices = pgTable(
  'devices',
  {
    id: uuid('id').primaryKey().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    clientInstanceId: uuid('client_instance_id').notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    platform: devicePlatformEnum('platform').notNull(),
    appVersion: varchar('app_version', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'date' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    unique('devices_user_client_instance_uidx').on(table.userId, table.clientInstanceId),
    index('devices_user_id_idx').on(table.userId),
  ],
);

export type DeviceRow = typeof devices.$inferSelect;
export type NewDeviceRow = typeof devices.$inferInsert;
