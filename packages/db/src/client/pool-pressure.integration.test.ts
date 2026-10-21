import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import '../load-root-env.js';

import { loadDatabaseConfig, resolveTestDatabaseUrl } from '@project/config';

import { ensureMigratedTestDatabase } from '../testing/test-database.js';
import { createDatabase, type DatabaseHandle } from './connection.js';

/**
 * Bounded PostgreSQL pool pressure (Phase 8).
 * Uses a disposable small pool against the migrated *_test database — does not kill shared Compose.
 */
describe('PostgreSQL pool pressure (Phase 8)', () => {
  let migratedUrl: string;
  let sharedHandle: DatabaseHandle;

  beforeAll(async () => {
    const setup = await ensureMigratedTestDatabase();
    migratedUrl = setup.databaseUrl;
    sharedHandle = setup.handle;
  }, 120_000);

  afterAll(async () => {
    await sharedHandle?.close();
  });

  it('recovers after concurrent queries hold every connection in a small pool', async () => {
    const base = loadDatabaseConfig();
    const tight = createDatabase({
      ...base,
      databaseUrl: resolveTestDatabaseUrl(),
      poolMax: 2,
      connectionTimeoutMs: 3_000,
      idleTimeoutMs: 2_000,
    });

    try {
      expect(tight.config.databaseUrl).toBe(migratedUrl);
      expect(tight.config.poolMax).toBe(2);

      const holdMs = 150;
      const racing = 8;
      const outcomes = await Promise.allSettled(
        Array.from({ length: racing }, async () => {
          const client = await tight.pool.connect();
          try {
            await client.query('SELECT pg_sleep($1)', [holdMs / 1000]);
            return 'ok' as const;
          } finally {
            client.release();
          }
        }),
      );

      const fulfilled = outcomes.filter((item) => item.status === 'fulfilled');
      const rejected = outcomes.filter((item) => item.status === 'rejected');
      // With max=2 and short timeout, some contenders may time out — that is expected backpressure.
      expect(fulfilled.length).toBeGreaterThanOrEqual(2);
      expect(fulfilled.length + rejected.length).toBe(racing);

      // After pressure clears, the pool must still serve new work.
      const ping = await tight.pool.query('SELECT 1 AS ok');
      expect(ping.rows[0]?.ok).toBe(1);
      expect(tight.pool.totalCount).toBeLessThanOrEqual(2);
      expect(tight.pool.waitingCount).toBe(0);
    } finally {
      await tight.close();
    }
  }, 60_000);

  it('keeps the shared migrated handle usable after a separate tight pool is closed', async () => {
    const result = await sharedHandle.pool.query('SELECT 1 AS ok');
    expect(result.rows[0]?.ok).toBe(1);
  });
});
