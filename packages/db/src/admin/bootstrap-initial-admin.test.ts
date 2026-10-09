import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';

import '../load-root-env.js';

import { bootstrapInitialAdmin, BootstrapError } from './bootstrap-initial-admin.js';
import { adminAuditLogs } from '../schema/admin-audit-logs.js';
import { adminUsers } from '../schema/admin-users.js';
import { users } from '../schema/users.js';
import { UsersRepository } from '../repositories/users-repository.js';
import type { DatabaseHandle } from '../client/connection.js';
import { ensureMigratedTestDatabase, truncateAllTables } from '../testing/test-database.js';

describe('bootstrapInitialAdmin', () => {
  let database: DatabaseHandle;

  beforeAll(async () => {
    const migrated = await ensureMigratedTestDatabase();
    database = migrated.handle;
  }, 120_000);

  beforeEach(async () => {
    await truncateAllTables(database);
  });

  afterAll(async () => {
    if (database) {
      await database.close();
    }
  });

  async function createEligibleUser(email: string, options?: { verified?: boolean }) {
    const repo = new UsersRepository(database.db);
    const user = await repo.create({ email, displayName: 'Bootstrap User' });
    if (options?.verified !== false) {
      await database.db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
    }
    return repo.findActiveByEmail(email);
  }

  it('grants SUPER_ADMIN and writes an atomic audit record', async () => {
    const user = await createEligibleUser('bootstrap.ok@example.com');
    expect(user).toBeTruthy();

    const result = await bootstrapInitialAdmin(database.db, {
      email: 'bootstrap.ok@example.com',
      confirm: true,
      environment: 'test',
    });

    expect(result.adminUser.role).toBe('SUPER_ADMIN');
    expect(result.adminUser.status).toBe('ACTIVE');
    expect(result.auditLog.action).toBe('admin.bootstrap.completed');
    expect(result.auditLog.metadata).not.toHaveProperty('password');
    expect(JSON.stringify(result.auditLog.metadata)).not.toMatch(/FAKE_PASSWORD|token|cookie/i);

    const grants = await database.db.select().from(adminUsers);
    const audits = await database.db
      .select()
      .from(adminAuditLogs)
      .where(eq(adminAuditLogs.action, 'admin.bootstrap.completed'));
    expect(grants).toHaveLength(1);
    expect(audits).toHaveLength(1);
  });

  it('rejects missing confirmation', async () => {
    await createEligibleUser('bootstrap.noconfirm@example.com');
    await expect(
      bootstrapInitialAdmin(database.db, {
        email: 'bootstrap.noconfirm@example.com',
        confirm: false,
        environment: 'test',
      }),
    ).rejects.toMatchObject({ code: 'CONFIRMATION_REQUIRED' } satisfies Partial<BootstrapError>);
    expect(await database.db.select().from(adminUsers)).toHaveLength(0);
  });

  it('rejects unknown users', async () => {
    await expect(
      bootstrapInitialAdmin(database.db, {
        email: 'missing@example.com',
        confirm: true,
        environment: 'test',
      }),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });

  it('rejects disabled users', async () => {
    const repo = new UsersRepository(database.db);
    const user = await repo.create({
      email: 'disabled@example.com',
      status: 'DISABLED',
    });
    await database.db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));

    await expect(
      bootstrapInitialAdmin(database.db, {
        email: 'disabled@example.com',
        confirm: true,
        environment: 'test',
      }),
    ).rejects.toMatchObject({ code: 'USER_INELIGIBLE' });
  });

  it('rejects soft-deleted users', async () => {
    const repo = new UsersRepository(database.db);
    const user = await repo.create({ email: 'deleted@example.com' });
    await database.db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
    await repo.softDelete(user.id);

    await expect(
      bootstrapInitialAdmin(database.db, {
        email: 'deleted@example.com',
        confirm: true,
        environment: 'test',
      }),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });

  it('rejects unverified users without override', async () => {
    await createEligibleUser('unverified@example.com', { verified: false });
    await expect(
      bootstrapInitialAdmin(database.db, {
        email: 'unverified@example.com',
        confirm: true,
        environment: 'production',
      }),
    ).rejects.toMatchObject({ code: 'EMAIL_UNVERIFIED' });
  });

  it('allows unverified override only outside production', async () => {
    await createEligibleUser('dev.unverified@example.com', { verified: false });
    const result = await bootstrapInitialAdmin(database.db, {
      email: 'dev.unverified@example.com',
      confirm: true,
      environment: 'development',
      allowUnverified: true,
    });
    expect(result.usedUnverifiedOverride).toBe(true);
    expect(result.auditLog.metadata).toMatchObject({ usedUnverifiedOverride: true });
  });

  it('forbids unverified override in production', async () => {
    await createEligibleUser('prod.unverified@example.com', { verified: false });
    await expect(
      bootstrapInitialAdmin(database.db, {
        email: 'prod.unverified@example.com',
        confirm: true,
        environment: 'production',
        allowUnverified: true,
      }),
    ).rejects.toMatchObject({ code: 'PRODUCTION_OVERRIDE_FORBIDDEN' });
  });

  it('refuses repeat bootstrap', async () => {
    await createEligibleUser('first@example.com');
    await bootstrapInitialAdmin(database.db, {
      email: 'first@example.com',
      confirm: true,
      environment: 'test',
    });
    await createEligibleUser('second@example.com');
    await expect(
      bootstrapInitialAdmin(database.db, {
        email: 'second@example.com',
        confirm: true,
        environment: 'test',
      }),
    ).rejects.toMatchObject({ code: 'ALREADY_BOOTSTRAPPED' });
    expect(await database.db.select().from(adminUsers)).toHaveLength(1);
  });

  it('serializes concurrent bootstrap attempts', async () => {
    await createEligibleUser('race.a@example.com');
    await createEligibleUser('race.b@example.com');

    const results = await Promise.allSettled([
      bootstrapInitialAdmin(database.db, {
        email: 'race.a@example.com',
        confirm: true,
        environment: 'test',
      }),
      bootstrapInitialAdmin(database.db, {
        email: 'race.b@example.com',
        confirm: true,
        environment: 'test',
      }),
    ]);

    const fulfilled = results.filter((entry) => entry.status === 'fulfilled');
    const rejected = results.filter((entry) => entry.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(await database.db.select().from(adminUsers)).toHaveLength(1);
    expect(
      await database.db
        .select()
        .from(adminAuditLogs)
        .where(eq(adminAuditLogs.action, 'admin.bootstrap.completed')),
    ).toHaveLength(1);
  });
});
