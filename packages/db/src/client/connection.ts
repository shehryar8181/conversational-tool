import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { loadDatabaseConfig, type DatabaseConfig } from '@project/config';

import * as schema from '../schema/index.js';
import { DatabaseError } from '../errors/database-error.js';

export type AppDatabase = NodePgDatabase<typeof schema>;

export interface DatabaseHandle {
  db: AppDatabase;
  pool: Pool;
  config: DatabaseConfig;
  close: () => Promise<void>;
}

let sharedHandle: DatabaseHandle | null = null;

function createPool(config: DatabaseConfig): Pool {
  return new Pool({
    connectionString: config.databaseUrl,
    max: config.poolMax,
    idleTimeoutMillis: config.idleTimeoutMs,
    connectionTimeoutMillis: config.connectionTimeoutMs,
  });
}

/**
 * Create a database handle. Prefer getDatabase() for the API singleton.
 */
export function createDatabase(config: DatabaseConfig = loadDatabaseConfig()): DatabaseHandle {
  const pool = createPool(config);
  const db = drizzle(pool, {
    schema,
    logger: config.logQueries
      ? {
          logQuery(query) {
            // Development-only diagnostic logging. Never log connection strings.
            console.debug('[db:query]', query);
          },
        }
      : false,
  });

  return {
    db,
    pool,
    config,
    close: async () => {
      await pool.end();
    },
  };
}

export function getDatabase(): DatabaseHandle {
  if (!sharedHandle) {
    sharedHandle = createDatabase();
  }
  return sharedHandle;
}

export function setSharedDatabase(handle: DatabaseHandle | null): void {
  sharedHandle = handle;
}

export async function closeSharedDatabase(): Promise<void> {
  if (!sharedHandle) {
    return;
  }
  const handle = sharedHandle;
  sharedHandle = null;
  await handle.close();
}

export async function verifyDatabaseConnection(handle: DatabaseHandle): Promise<void> {
  try {
    await handle.pool.query('SELECT 1');
  } catch (error) {
    throw new DatabaseError('CONNECTION_FAILURE', 'Database connectivity check failed.', error);
  }
}
