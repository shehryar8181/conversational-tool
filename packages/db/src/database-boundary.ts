/**
 * Database layer boundary for M1.
 * Drizzle, schema, and migrations will be added in a later milestone.
 */

export interface DatabaseClient {
  /**
   * Placeholder connectivity check.
   * Real database access is intentionally not implemented in M1.
   */
  ping(): Promise<'ready' | 'unavailable'>;
}

export function createDatabaseBoundary(): DatabaseClient {
  return {
    async ping() {
      return 'unavailable';
    },
  };
}
