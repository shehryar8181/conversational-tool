import type { AppDatabase } from './connection.js';
import { DatabaseError, mapDatabaseError } from '../errors/database-error.js';

export type TransactionClient = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

/**
 * Run work inside a PostgreSQL transaction.
 * The callback receives a transactional Drizzle client.
 */
export async function withTransaction<T>(
  db: AppDatabase,
  work: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  try {
    return await db.transaction(async (tx) => work(tx));
  } catch (error) {
    if (error instanceof DatabaseError) {
      throw error;
    }
    throw new DatabaseError(
      'TRANSACTION_FAILURE',
      'Database transaction failed.',
      mapDatabaseError(error),
    );
  }
}
