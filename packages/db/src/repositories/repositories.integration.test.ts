import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import '../load-root-env.js';

import { sql } from 'drizzle-orm';

import { createDatabase, type DatabaseHandle } from '../client/connection.js';
import { withTransaction } from '../client/transaction.js';
import { DatabaseError } from '../errors/database-error.js';
import { createId } from '../lib/identifiers.js';
import {
  ensureMigratedTestDatabase,
  resetTestDatabaseSchema,
  truncateAllTables,
} from '../testing/test-database.js';
import { createUserWithPersonalWorkspace } from './onboarding.js';
import { UsersRepository } from './users-repository.js';
import { WorkspaceMembersRepository } from './workspace-members-repository.js';
import { WorkspacesRepository } from './workspaces-repository.js';

describe('@project/db integration', () => {
  let databaseUrl: string;
  let handle: DatabaseHandle;

  beforeAll(async () => {
    const setup = await ensureMigratedTestDatabase();
    databaseUrl = setup.databaseUrl;
    handle = setup.handle;
  }, 120_000);

  afterAll(async () => {
    await handle.close();
  });

  beforeEach(async () => {
    await truncateAllTables(handle);
  }, 60_000);

  it('connects to PostgreSQL', async () => {
    const result = await handle.pool.query('SELECT 1 AS value');
    expect(result.rows[0]?.value).toBe(1);
  });

  it('has foundational tables after migration', async () => {
    const tables = await handle.pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1)`,
      [['users', 'workspaces', 'workspace_members', 'devices']],
    );
    const names = tables.rows.map((row) => row.tablename).sort();
    expect(names).toEqual(['devices', 'users', 'workspace_members', 'workspaces']);
  });

  it('creates and finds users by normalized email', async () => {
    const users = new UsersRepository(handle.db);
    const created = await users.create({
      email: '  User@Example.com ',
      displayName: 'Ada',
    });

    expect(created.email).toBe('user@example.com');
    const found = await users.findActiveByEmail('USER@example.com');
    expect(found?.id).toBe(created.id);
  });

  it('rejects duplicate normalized emails', async () => {
    const users = new UsersRepository(handle.db);
    await users.create({ email: 'dup@example.com' });

    await expect(users.create({ email: 'DUP@example.com' })).rejects.toMatchObject({
      code: 'CONSTRAINT_VIOLATION',
    } satisfies Partial<DatabaseError>);
  });

  it('updates updated_at on user changes', async () => {
    const users = new UsersRepository(handle.db);
    const created = await users.create({ email: `update-${createId()}@example.com` });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const updated = await users.update(created.id, { displayName: 'Updated' });

    expect(updated.displayName).toBe('Updated');
    expect(updated.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
  });

  it('excludes soft-deleted users from normal queries', async () => {
    const users = new UsersRepository(handle.db);
    const created = await users.create({ email: `soft-${createId()}@example.com` });
    await users.softDelete(created.id);

    expect(await users.findActiveById(created.id)).toBeNull();
    expect(await users.findActiveByEmail(created.email)).toBeNull();
  });

  it('creates workspaces and memberships', async () => {
    const users = new UsersRepository(handle.db);
    const workspaces = new WorkspacesRepository(handle.db);
    const members = new WorkspaceMembersRepository(handle.db);

    const user = await users.create({ email: `member-${createId()}@example.com` });
    const workspace = await workspaces.create({
      name: 'Team Space',
      type: 'TEAM',
      slug: `team-${createId().slice(0, 8)}`,
    });
    const membership = await members.addMember({
      workspaceId: workspace.id,
      userId: user.id,
      role: 'OWNER',
    });

    expect(membership.role).toBe('OWNER');
    expect(await members.findMembership(workspace.id, user.id)).not.toBeNull();
  });

  it('rejects duplicate workspace memberships', async () => {
    const users = new UsersRepository(handle.db);
    const workspaces = new WorkspacesRepository(handle.db);
    const members = new WorkspaceMembersRepository(handle.db);

    const user = await users.create({ email: `dup-member-${createId()}@example.com` });
    const workspace = await workspaces.create({
      name: 'Dup Workspace',
      type: 'PERSONAL',
      slug: `dup-${createId().slice(0, 8)}`,
      personalOwnerUserId: user.id,
    });
    await members.addMember({ workspaceId: workspace.id, userId: user.id, role: 'OWNER' });

    await expect(
      members.addMember({ workspaceId: workspace.id, userId: user.id, role: 'MEMBER' }),
    ).rejects.toMatchObject({ code: 'CONSTRAINT_VIOLATION' });
  });

  it('enforces foreign keys for memberships', async () => {
    const members = new WorkspaceMembersRepository(handle.db);

    await expect(
      members.addMember({
        workspaceId: createId(),
        userId: createId(),
        role: 'MEMBER',
      }),
    ).rejects.toMatchObject({ code: 'CONSTRAINT_VIOLATION' });
  });

  it('rejects invalid enum values at the database boundary', async () => {
    await expect(
      handle.db.execute(
        sql`INSERT INTO users (id, email, status, created_at, updated_at)
            VALUES (${createId()}, ${`bad-${createId()}@example.com`}, ${'NOT_A_STATUS'}, NOW(), NOW())`,
      ),
    ).rejects.toBeTruthy();
  });

  it('creates user + personal workspace + owner membership atomically', async () => {
    const result = await createUserWithPersonalWorkspace(handle.db, {
      user: { email: `onboard-${createId()}@example.com`, displayName: 'Owner' },
    });

    expect(result.workspace.type).toBe('PERSONAL');
    expect(result.workspace.personalOwnerUserId).toBe(result.user.id);
    expect(result.membership.role).toBe('OWNER');
    expect(result.membership.userId).toBe(result.user.id);
  });

  it('rolls back workspace creation when membership fails', async () => {
    const users = new UsersRepository(handle.db);
    const user = await users.create({ email: `rollback-${createId()}@example.com` });

    await expect(
      withTransaction(handle.db, async (tx) => {
        const workspaces = new WorkspacesRepository(tx);
        const members = new WorkspaceMembersRepository(tx);
        const workspace = await workspaces.create({
          name: 'Rollback Space',
          type: 'TEAM',
          slug: `rollback-${createId().slice(0, 8)}`,
        });
        await members.addMember({
          workspaceId: workspace.id,
          userId: createId(),
          role: 'OWNER',
        });
        return workspace;
      }),
    ).rejects.toBeTruthy();

    const remaining = await handle.pool.query(
      `SELECT COUNT(*)::int AS count FROM workspaces WHERE name = $1`,
      ['Rollback Space'],
    );
    expect(remaining.rows[0]?.count).toBe(0);
    expect(user.id).toBeTruthy();
  });

  it('can migrate a clean test database reproducibly', async () => {
    await handle.close();
    await resetTestDatabaseSchema(databaseUrl);
    const remigrated = createDatabase({
      databaseUrl,
      poolMax: 5,
      idleTimeoutMs: 10_000,
      connectionTimeoutMs: 5_000,
      logQueries: false,
    });
    handle = remigrated;

    const tables = await handle.pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name IN (
         'users','workspaces','workspace_members','devices',
         'auth_sessions','auth_accounts','auth_verifications','auth_rate_limits'
       )`,
    );
    expect(tables.rows[0]?.count).toBe('8');
  }, 120_000);
});
