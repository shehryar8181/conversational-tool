#!/usr/bin/env node
/**
 * Create/migrate the isolated *_test database for E2E and integration tooling.
 */
import '../load-root-env.js';

import { ensureMigratedTestDatabase } from '../testing/test-database.js';

async function main(): Promise<void> {
  const migrated = await ensureMigratedTestDatabase();
  console.log(
    JSON.stringify({
      status: 'ok',
      database: new URL(migrated.databaseUrl).pathname.replace(/^\//, ''),
    }),
  );
  await migrated.handle.close();
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown failure';
  console.error(JSON.stringify({ status: 'error', message }));
  process.exitCode = 1;
});
