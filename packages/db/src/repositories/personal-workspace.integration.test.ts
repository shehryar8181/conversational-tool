import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import '../load-root-env.js';

import { createId } from '../lib/identifiers.js';
import { ensureMigratedTestDatabase, truncateAllTables } from '../testing/test-database.js';
import type { DatabaseHandle } from '../client/connection.js';
import { ensurePersonalWorkspaceForUser } from './personal-workspace.js';
import { UsersRepository } from './users-repository.js';
import { WorkspaceMembersRepository } from './workspace-members-repository.js';
import { WorkspacesRepository } from './workspaces-repository.js';

describe('personal workspace provisioning', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    const setup = await ensureMigratedTestDatabase();
    handle = setup.handle;
  }, 120_000);

  afterAll(async () => {
    await handle?.close();
  });

  beforeEach(async () => {
    await truncateAllTables(handle);
  }, 60_000);

  it('provisions exactly one personal workspace with OWNER membership', async () => {
    const users = new UsersRepository(handle.db);
    const user = await users.create({ email: `pw-${createId()}@example.com` });

    const first = await ensurePersonalWorkspaceForUser(handle.db, user.id);
    expect(first.workspace.type).toBe('PERSONAL');
    expect(first.workspace.personalOwnerUserId).toBe(user.id);
    expect(first.membership.role).toBe('OWNER');

    const second = await ensurePersonalWorkspaceForUser(handle.db, user.id);
    expect(second.workspace.id).toBe(first.workspace.id);

    const count = await handle.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM workspaces
       WHERE personal_owner_user_id = $1 AND deleted_at IS NULL`,
      [user.id],
    );
    expect(count.rows[0]?.count).toBe(1);

    const memberCount = await handle.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM workspace_members
       WHERE workspace_id = $1 AND user_id = $2`,
      [first.workspace.id, user.id],
    );
    expect(memberCount.rows[0]?.count).toBe(1);
  });

  it('is safe under concurrent provisioning', async () => {
    const users = new UsersRepository(handle.db);
    const user = await users.create({ email: `concurrent-${createId()}@example.com` });

    const results = await Promise.all(
      Array.from({ length: 8 }, () => ensurePersonalWorkspaceForUser(handle.db, user.id)),
    );

    const workspaceIds = new Set(results.map((result) => result.workspace.id));
    expect(workspaceIds.size).toBe(1);

    const count = await handle.pool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM workspaces
       WHERE personal_owner_user_id = $1 AND type = 'PERSONAL' AND deleted_at IS NULL`,
      [user.id],
    );
    expect(count.rows[0]?.count).toBe(1);
  });

  it('recovers when user exists without a personal workspace', async () => {
    const users = new UsersRepository(handle.db);
    const user = await users.create({ email: `recover-${createId()}@example.com` });

    // Simulate auth user commit without successful provisioning.
    const workspaces = new WorkspacesRepository(handle.db);
    expect(await workspaces.findActivePersonalByOwner(user.id)).toBeNull();

    const provisioned = await ensurePersonalWorkspaceForUser(handle.db, user.id);
    expect(provisioned.workspace.personalOwnerUserId).toBe(user.id);
  });

  it('does not treat soft-deleted personal workspaces as active', async () => {
    const users = new UsersRepository(handle.db);
    const user = await users.create({ email: `deleted-ws-${createId()}@example.com` });
    const first = await ensurePersonalWorkspaceForUser(handle.db, user.id);

    const workspaces = new WorkspacesRepository(handle.db);
    await workspaces.softDelete(first.workspace.id);

    const recovered = await ensurePersonalWorkspaceForUser(handle.db, user.id);
    expect(recovered.workspace.id).not.toBe(first.workspace.id);
    expect(recovered.workspace.deletedAt).toBeNull();
  });

  it('fails safely on inconsistent owner membership role', async () => {
    const users = new UsersRepository(handle.db);
    const user = await users.create({ email: `bad-role-${createId()}@example.com` });
    const workspaces = new WorkspacesRepository(handle.db);
    const members = new WorkspaceMembersRepository(handle.db);

    const workspace = await workspaces.create({
      name: 'Broken',
      type: 'PERSONAL',
      slug: `broken-${createId().slice(0, 8)}`,
      personalOwnerUserId: user.id,
    });
    await members.addMember({
      workspaceId: workspace.id,
      userId: user.id,
      role: 'MEMBER',
    });

    await expect(ensurePersonalWorkspaceForUser(handle.db, user.id)).rejects.toMatchObject({
      code: 'CONSTRAINT_VIOLATION',
    });
  });
});
