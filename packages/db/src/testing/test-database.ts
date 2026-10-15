import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

import { loadDatabaseConfig, resolveTestDatabaseUrl } from '@project/config';

import { createDatabase, type DatabaseHandle } from '../client/connection.js';
import { sql } from 'drizzle-orm';

const migrationsFolder = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../drizzle/migrations',
);

function adminConnectionString(databaseUrl: string): { adminUrl: string; databaseName: string } {
  const url = new URL(databaseUrl);
  const databaseName = url.pathname.replace(/^\//, '');
  url.pathname = '/postgres';
  return { adminUrl: url.toString(), databaseName };
}

/**
 * Ensure the dedicated test database exists, then migrate it from zero schema state.
 */
export async function ensureMigratedTestDatabase(): Promise<{
  databaseUrl: string;
  handle: DatabaseHandle;
}> {
  const databaseUrl = resolveTestDatabaseUrl();
  const { adminUrl, databaseName } = adminConnectionString(databaseUrl);

  if (!databaseName.endsWith('_test')) {
    throw new Error('Refusing to run destructive test setup against a non-test database name.');
  }

  const adminPool = new Pool({ connectionString: adminUrl });
  try {
    const existing = await adminPool.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      databaseName,
    ]);
    if (existing.rowCount === 0) {
      await adminPool.query(`CREATE DATABASE "${databaseName}"`);
    }
  } finally {
    await adminPool.end();
  }

  const migratePool = new Pool({ connectionString: databaseUrl });
  const migrateDb = drizzle(migratePool);
  try {
    await migrate(migrateDb, { migrationsFolder });
  } finally {
    await migratePool.end();
  }

  const baseConfig = loadDatabaseConfig();
  const handle = createDatabase({
    ...baseConfig,
    databaseUrl,
  });

  return { databaseUrl, handle };
}

export async function resetTestDatabaseSchema(databaseUrl: string): Promise<void> {
  const { adminUrl, databaseName } = adminConnectionString(databaseUrl);
  if (!databaseName.endsWith('_test')) {
    throw new Error('Refusing to drop a non-test database.');
  }

  const adminPool = new Pool({ connectionString: adminUrl });
  try {
    await adminPool.query(
      `
      SELECT pg_terminate_backend(pid)
      FROM pg_stat_activity
      WHERE datname = $1 AND pid <> pg_backend_pid()
      `,
      [databaseName],
    );
    await adminPool.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
    await adminPool.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await adminPool.end();
  }

  const migratePool = new Pool({ connectionString: databaseUrl });
  const migrateDb = drizzle(migratePool);
  try {
    await migrate(migrateDb, { migrationsFolder });
  } finally {
    await migratePool.end();
  }
}

export async function truncateAllTables(handle: DatabaseHandle): Promise<void> {
  const databaseName = new URL(handle.config.databaseUrl).pathname.replace(/^\//, '');
  if (!databaseName.endsWith('_test')) {
    throw new Error('Refusing to truncate a non-test database.');
  }

  await handle.db.execute(
    sql`TRUNCATE TABLE paddle_webhook_events, paddle_subscriptions, paddle_checkout_attempts, product_analytics_events, privacy_deletion_requests, privacy_export_requests, notification_deliveries, admin_audit_logs, admin_users, auth_rate_limits, auth_verifications, auth_sessions, auth_accounts, devices, model_routing_overrides, prompt_active_versions, prompt_versions, ai_quota_reservations, entitlement_assignments, ai_usage_events, resume_imports, user_professional_profiles, conversation_turns, conversation_sessions, workspace_members, workspaces, users RESTART IDENTITY CASCADE`,
  );
}
