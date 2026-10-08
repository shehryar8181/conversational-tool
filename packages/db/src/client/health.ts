import type { DatabaseHandle } from './connection.js';

export type DatabaseHealthStatus = 'ok' | 'unavailable';

export interface DatabaseHealthResult {
  status: DatabaseHealthStatus;
}

/**
 * Lightweight readiness probe. Does not leak low-level errors to callers.
 */
export async function checkDatabaseHealth(handle: DatabaseHandle): Promise<DatabaseHealthResult> {
  try {
    await handle.pool.query('SELECT 1');
    return { status: 'ok' };
  } catch {
    return { status: 'unavailable' };
  }
}
