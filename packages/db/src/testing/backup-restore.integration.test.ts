import { execFile } from 'node:child_process';
import { access, mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';

import '../load-root-env.js';

import { createId } from '../lib/identifiers.js';
import { ensureMigratedTestDatabase, truncateAllTables } from './test-database.js';
import type { DatabaseHandle } from '../client/connection.js';
import { UsersRepository } from '../repositories/users-repository.js';

const execFileAsync = promisify(execFile);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const backupDir = path.join(repoRoot, 'infrastructure/ops/backups/phase5-restore-drill');
const drillEvidencePath = path.join(
  repoRoot,
  'infrastructure/ops/readiness-results/backup-restore-drill.json',
);

function adminUrlFrom(databaseUrl: string): { adminUrl: string; databaseName: string } {
  const url = new URL(databaseUrl);
  const databaseName = url.pathname.replace(/^\//, '');
  url.pathname = '/postgres';
  return { adminUrl: url.toString(), databaseName };
}

function siblingDatabaseUrl(databaseUrl: string, name: string): string {
  const url = new URL(databaseUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

/**
 * Disposable backup → restore drill against the local *_test Postgres.
 * Uses host `pg_dump`/`pg_restore` when available, otherwise Docker exec into saas-postgres.
 * Never prints connection secrets.
 */
describe('PostgreSQL backup/restore drill (Phase 5)', () => {
  let handle: DatabaseHandle;
  let databaseUrl: string;
  let markerEmail: string;
  const restoreDbName = `conversational_tool_p5_restore`;

  beforeAll(async () => {
    const setup = await ensureMigratedTestDatabase();
    handle = setup.handle;
    databaseUrl = setup.databaseUrl;
    await truncateAllTables(handle);
    markerEmail = `p5-restore-${createId()}@example.com`;
    await new UsersRepository(handle.db).create({ email: markerEmail });
  }, 120_000);

  afterAll(async () => {
    await handle?.close();
    const { adminUrl } = adminUrlFrom(databaseUrl);
    const admin = new Pool({ connectionString: adminUrl });
    try {
      await admin.query(
        `
        SELECT pg_terminate_backend(pid)
        FROM pg_stat_activity
        WHERE datname = $1 AND pid <> pg_backend_pid()
        `,
        [restoreDbName],
      );
      await admin.query(`DROP DATABASE IF EXISTS "${restoreDbName}"`);
    } catch {
      // Best-effort cleanup of the disposable restore DB.
    } finally {
      await admin.end();
    }
    try {
      const files = await readdir(backupDir);
      for (const file of files) {
        await unlink(path.join(backupDir, file)).catch(() => undefined);
      }
    } catch {
      // ignore
    }
  }, 60_000);

  it('backs up synthetic rows and restores them into a disposable *_restore database', async () => {
    await mkdir(backupDir, { recursive: true });
    const dumpPath = path.join(backupDir, `phase5-${Date.now()}.dump`);

    const hasHostPgDump = await commandExists('pg_dump');
    if (hasHostPgDump) {
      await execFileAsync('pg_dump', [`--dbname=${databaseUrl}`, '--format=custom', `--file=${dumpPath}`], {
        windowsHide: true,
      });
    } else {
      const container = process.env.BACKUP_POSTGRES_CONTAINER ?? 'saas-postgres';
      const pgUser = process.env.POSTGRES_USER ?? 'saas_dev';
      const sourceDb = adminUrlFrom(databaseUrl).databaseName;
      const remote = `/tmp/phase5-${Date.now()}.dump`;
      // Prefer the running local compose Postgres; never print credentials.
      await execFileAsync(
        'docker',
        ['exec', container, 'pg_dump', '-U', pgUser, '-d', sourceDb, '-Fc', '-f', remote],
        { windowsHide: true },
      );
      await execFileAsync('docker', ['cp', `${container}:${remote}`, dumpPath], { windowsHide: true });
      await execFileAsync('docker', ['exec', container, 'rm', '-f', remote], { windowsHide: true });
    }

    const info = await stat(dumpPath);
    expect(info.size).toBeGreaterThan(16);

    const restoreUrl = siblingDatabaseUrl(databaseUrl, restoreDbName);
    expect(/_restore/i.test(restoreDbName)).toBe(true);

    const { adminUrl } = adminUrlFrom(databaseUrl);
    const admin = new Pool({ connectionString: adminUrl });
    try {
      await admin.query(`DROP DATABASE IF EXISTS "${restoreDbName}"`);
      await admin.query(`CREATE DATABASE "${restoreDbName}"`);
    } finally {
      await admin.end();
    }

    if (hasHostPgDump) {
      await execFileAsync(
        'pg_restore',
        [`--dbname=${restoreUrl}`, '--clean', '--if-exists', '--no-owner', '--no-acl', dumpPath],
        { windowsHide: true },
      );
    } else {
      const container = process.env.BACKUP_POSTGRES_CONTAINER ?? 'saas-postgres';
      const remote = `/tmp/phase5-restore-${Date.now()}.dump`;
      const pgUser = process.env.POSTGRES_USER ?? 'saas_dev';
      await execFileAsync('docker', ['cp', dumpPath, `${container}:${remote}`], { windowsHide: true });
      // pg_restore may exit non-zero with benign notices; validate data separately.
      try {
        await execFileAsync(
          'docker',
          [
            'exec',
            container,
            'pg_restore',
            '-U',
            pgUser,
            '-d',
            restoreDbName,
            '--clean',
            '--if-exists',
            '--no-owner',
            '--no-acl',
            remote,
          ],
          { windowsHide: true },
        );
      } catch {
        // Continue to verification — incomplete restore fails the assertions below.
      }
      await execFileAsync('docker', ['exec', container, 'rm', '-f', remote], {
        windowsHide: true,
      }).catch(() => undefined);
    }

    const restored = new Pool({ connectionString: restoreUrl });
    try {
      const tables = await restored.query(
        `SELECT COUNT(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public'`,
      );
      expect(tables.rows[0]?.count).toBeGreaterThan(5);

      const users = await restored.query(`SELECT email FROM users WHERE email = $1`, [markerEmail]);
      expect(users.rowCount).toBe(1);
      expect(users.rows[0]?.email).toBe(markerEmail);
    } finally {
      await restored.end();
    }

    await access(dumpPath);

    // Evidence for M62 G09 — disposable logical dump/restore only (not PITR/offsite production DR).
    await mkdir(path.dirname(drillEvidencePath), { recursive: true });
    await writeFile(
      drillEvidencePath,
      `${JSON.stringify(
        {
          schemaVersion: 1,
          status: 'PASS',
          kind: 'logical_pg_dump_restore',
          disposableRestoreDatabase: restoreDbName,
          markerVerified: true,
          notProduction: true,
          generatedAt: new Date().toISOString(),
          notes:
            'Local disposable *_restore drill. Does not prove offsite backup storage, encryption, or point-in-time recovery.',
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
  }, 180_000);
});

async function commandExists(command: string): Promise<boolean> {
  try {
    await execFileAsync(command, ['--version'], { windowsHide: true });
    return true;
  } catch {
    return false;
  }
}
