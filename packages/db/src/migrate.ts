import './load-root-env.js';

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

import { loadDatabaseConfig } from '@project/config';

const root = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(root, '../drizzle/migrations');

async function main(): Promise<void> {
  const config = loadDatabaseConfig();
  const pool = new Pool({ connectionString: config.databaseUrl });
  const db = drizzle(pool);

  try {
    await migrate(db, { migrationsFolder });
    console.log('[db] migrations applied successfully');
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error('[db] migration failed');
  process.exit(1);
});
