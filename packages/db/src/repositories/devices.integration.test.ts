import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import '../load-root-env.js';

import { createId } from '../lib/identifiers.js';
import { ensureMigratedTestDatabase, truncateAllTables } from '../testing/test-database.js';
import type { DatabaseHandle } from '../client/connection.js';
import { DevicesRepository } from './devices-repository.js';
import { UsersRepository } from './users-repository.js';

describe('devices repository', () => {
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

  it('enforces uniqueness on (user_id, client_instance_id)', async () => {
    const users = new UsersRepository(handle.db);
    const devices = new DevicesRepository(handle.db);
    const user = await users.create({ email: `dev-${createId()}@example.com` });
    const clientInstanceId = createId();

    await devices.create({
      userId: user.id,
      clientInstanceId,
      name: 'Laptop',
      platform: 'WINDOWS',
    });

    await expect(
      devices.create({
        userId: user.id,
        clientInstanceId,
        name: 'Laptop 2',
        platform: 'WINDOWS',
      }),
    ).rejects.toMatchObject({ code: 'CONSTRAINT_VIOLATION' });
  });

  it('scopes lookups and updates to the owner', async () => {
    const users = new UsersRepository(handle.db);
    const devices = new DevicesRepository(handle.db);
    const owner = await users.create({ email: `owner-${createId()}@example.com` });
    const other = await users.create({ email: `other-${createId()}@example.com` });
    const clientInstanceId = createId();

    const created = await devices.create({
      userId: owner.id,
      clientInstanceId,
      name: 'Desktop',
      platform: 'MACOS',
    });

    expect(await devices.findByOwnerAndId(other.id, created.id)).toBeNull();
    await expect(
      devices.updateMetadata(other.id, created.id, { name: 'Hijack' }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('revokes idempotently and rejects heartbeat afterward', async () => {
    const users = new UsersRepository(handle.db);
    const devices = new DevicesRepository(handle.db);
    const user = await users.create({ email: `revoke-${createId()}@example.com` });
    const created = await devices.create({
      userId: user.id,
      clientInstanceId: createId(),
      name: 'Tablet',
      platform: 'LINUX',
      appVersion: '1.0.0',
    });

    const first = await devices.revoke(user.id, created.id);
    const second = await devices.revoke(user.id, created.id);
    expect(first.revokedAt).not.toBeNull();
    expect(second.revokedAt?.getTime()).toBe(first.revokedAt?.getTime());

    await expect(devices.heartbeat(user.id, created.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('updates last_seen_at on heartbeat', async () => {
    const users = new UsersRepository(handle.db);
    const devices = new DevicesRepository(handle.db);
    const user = await users.create({ email: `hb-${createId()}@example.com` });
    const created = await devices.create({
      userId: user.id,
      clientInstanceId: createId(),
      name: 'Box',
      platform: 'WINDOWS',
      appVersion: '1.0.0',
    });

    await new Promise((resolve) => setTimeout(resolve, 5));
    const beat = await devices.heartbeat(user.id, created.id, '1.0.1');
    expect(beat.appVersion).toBe('1.0.1');
    expect(beat.lastSeenAt?.getTime()).toBeGreaterThan(created.lastSeenAt?.getTime() ?? 0);
  });

  it('does not store secrets or fingerprint fields', async () => {
    const columns = await handle.pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'devices'`,
    );
    const names = columns.rows.map((row) => row.column_name);
    expect(names).not.toContain('password');
    expect(names).not.toContain('token');
    expect(names).not.toContain('api_key');
    expect(names).not.toContain('mac_address');
    expect(names).not.toContain('hardware_id');
  });
});
