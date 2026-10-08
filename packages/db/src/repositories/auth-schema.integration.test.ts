import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import '../load-root-env.js';

import { sql } from 'drizzle-orm';

import type { DatabaseHandle } from '../client/connection.js';
import { ensureMigratedTestDatabase, truncateAllTables } from '../testing/test-database.js';
import { UsersRepository } from './users-repository.js';

describe('Authentication schema (M6)', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    const setup = await ensureMigratedTestDatabase();
    handle = setup.handle;
  }, 120_000);

  afterAll(async () => {
    await handle.close();
  });

  beforeEach(async () => {
    await truncateAllTables(handle);
  });

  it('has auth tables and email_verified without a second users table', async () => {
    const tables = await handle.pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );
    const names = tables.rows.map((row) => row.tablename);
    expect(names).toContain('users');
    expect(names).toContain('auth_sessions');
    expect(names).toContain('auth_accounts');
    expect(names).toContain('auth_verifications');
    expect(names).toContain('auth_rate_limits');
    expect(names).not.toContain('auth_users');

    const columns = await handle.pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'users'`,
    );
    expect(columns.rows.map((row) => row.column_name)).toContain('email_verified');
  });

  it('defaults email_verified to false and preserves workspace tables', async () => {
    const users = new UsersRepository(handle.db);
    const user = await users.create({ email: ' AuthSchema@Example.com ', displayName: 'Auth' });
    expect(user.email).toBe('authschema@example.com');
    expect(user.emailVerified).toBe(false);

    const workspaceCount = await handle.db.execute(
      sql`SELECT count(*)::int AS count FROM workspaces`,
    );
    expect(workspaceCount).toBeTruthy();
  }, 30_000);

  it('enforces foreign keys from auth_sessions to users', async () => {
    await expect(
      handle.pool.query(
        `INSERT INTO auth_sessions (id, expires_at, token, created_at, updated_at, user_id)
         VALUES (gen_random_uuid(), now(), 'tok', now(), now(), gen_random_uuid())`,
      ),
    ).rejects.toThrow();
  }, 30_000);
});
